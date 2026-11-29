package com.llmrix.model.apps.backend;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.llmrix.model.router.core.api.Usage;
import com.llmrix.model.router.core.api.chat.ChatChunk;
import com.llmrix.model.router.core.api.chat.ChatModel;
import com.llmrix.model.router.core.api.chat.ChatResponse;
import com.llmrix.model.router.core.api.chat.ChatRequest;
import com.llmrix.model.router.core.api.chat.Message;
import com.llmrix.model.router.core.engine.RoutedChatModel;
import com.llmrix.model.router.core.engine.RoutedChatModels;
import com.llmrix.model.router.core.exception.AuthenticationException;
import com.llmrix.model.router.spring.boot.http.security.ApiKeyFilter;
import com.llmrix.model.router.spring.boot.http.security.ApiKeyVerifier;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.test.context.TestExecutionListeners;
import org.springframework.test.context.support.DependencyInjectionTestExecutionListener;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.Flow;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@TestExecutionListeners(DependencyInjectionTestExecutionListener.class)
@SpringBootTest(properties = {
        "llmrix.model.router.integrations.openrouter.api-key=test-openrouter",
        "LLMRIX_CONSOLE_ADMIN_PASSWORD=test-console-password",
        "llmrix.model.router.http.auth.bootstrap-key=test-bootstrap"
})
class LlmrixModelBackendApplicationTest {
    @Autowired WebApplicationContext context;
    @Autowired ApiKeyVerifier verifier;
    @Autowired ObjectMapper json;
    @Autowired FixtureModel fixture;

    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context)
                .addFilter(new ApiKeyFilter(verifier), "/v1/*")
                .build();
    }

    @Test
    void protectsConsoleAndAppliesKeyLifecycleToGateway() throws Exception {
        mvc.perform(get("/api/www/auth/login"))
                .andExpect(status().isSeeOther())
                .andExpect(redirectedUrl("/login"));
        mvc.perform(get("/api/www/token/list")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/www/models/routes")).andExpect(status().isOk());
        mvc.perform(get("/v1/models")).andExpect(status().isUnauthorized());
        mvc.perform(get("/v1/models").header("Authorization", "Bearer test-bootstrap"))
                .andExpect(status().isOk());

        mvc.perform(post("/api/www/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"llmrix\",\"password\":\"llmrix\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.token").doesNotExist());

        String admin = login();
        JsonNode key = data("/api/www/token/create", admin, "{\"name\":\"Test key\"}");
        String bearer = "Bearer " + key.path("token").asText();
        long id = key.path("id").asLong();
        mvc.perform(get("/v1/models").header("Authorization", bearer)).andExpect(status().isOk());

        data("/api/www/token/toggle", admin, "{\"ids\":[" + id + "],\"status\":\"inactive\"}");
        mvc.perform(get("/v1/models").header("Authorization", bearer)).andExpect(status().isUnauthorized());
        data("/api/www/token/toggle", admin, "{\"ids\":[" + id + "],\"status\":\"active\"}");
        mvc.perform(get("/v1/models").header("Authorization", bearer)).andExpect(status().isOk());
        data("/api/www/token/delete", admin, "{\"ids\":[" + id + "]}");
        mvc.perform(get("/v1/models").header("Authorization", bearer)).andExpect(status().isUnauthorized());

        data("/api/www/auth/logout", admin, "{}");
        mvc.perform(get("/api/www/token/list").header("Authorization", admin))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void streamsChatWithHistoryAndAttachmentAndCancelsAnActiveRun() throws Exception {
        String admin = login();
        String thread = data("/api/www/models/thread/create", admin, "{\"title\":\"Chat\"}").path("threadId").asText();
        stream(admin, "{\"threadId\":\"" + thread + "\",\"content\":\"first\"}");

        var upload = mvc.perform(multipart("/api/www/chat/message/attachment")
                        .file(new MockMultipartFile("file", "notes.txt", "text/plain", "notes".getBytes(StandardCharsets.UTF_8)))
                        .header("Authorization", admin))
                .andExpect(status().isOk()).andReturn();
        String file = json.readTree(upload.getResponse().getContentAsString()).path("data").path("fileId").asText();
        stream(admin, "{\"threadId\":\"" + thread + "\",\"content\":\"second\",\"files\":[{\"fileId\":\"" + file + "\"}]}");

        assertThat(fixture.requests).hasSize(2);
        List<Message> messages = fixture.requests.get(1).messages();
        assertThat(messages).hasSize(3);
        assertThat(messages.subList(0, 2)).containsExactly(Message.user("first"), Message.assistant("reply"));
        assertThat(messages.get(2).contents()).hasSize(2);

        MvcResult active = start(admin, "{\"threadId\":\"" + thread + "\",\"content\":\"stop me\"}");
        assertThat(fixture.subscribed.await(5, TimeUnit.SECONDS)).isTrue();
        assertThat(data("/api/www/models/agent/thread/chat/stop", admin, "{\"threadId\":\"" + thread + "\"}").asBoolean()).isTrue();
        mvc.perform(asyncDispatch(active)).andExpect(status().isOk());
        assertThat(fixture.cancelled.await(5, TimeUnit.SECONDS)).isTrue();

        MvcResult rejected = start(admin, "{\"threadId\":\"" + thread + "\",\"content\":\"reject credentials\"}");
        mvc.perform(asyncDispatch(rejected)).andExpect(status().isOk())
                .andExpect(content().string(org.hamcrest.Matchers.containsString("UPSTREAM_AUTHENTICATION_FAILED")))
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("User not found"))));
    }

    @TestConfiguration(proxyBeanMethods = false)
    static class FixtureConfiguration {
        @Bean
        FixtureModel fixtureModel() {
            return new FixtureModel();
        }

        @Bean
        RoutedChatModels routedChatModels(FixtureModel model) {
            return new RoutedChatModels(Map.of("general", RoutedChatModel.of(model)));
        }
    }

    static class FixtureModel implements ChatModel {
        final List<ChatRequest> requests = new CopyOnWriteArrayList<>();
        final CountDownLatch subscribed = new CountDownLatch(1);
        final CountDownLatch cancelled = new CountDownLatch(1);

        @Override
        public ChatResponse chat(ChatRequest request) {
            throw new UnsupportedOperationException();
        }

        @Override
        public boolean supportsStreaming() {
            return true;
        }

        @Override
        public Flow.Publisher<ChatChunk> stream(ChatRequest request) {
            requests.add(request);
            Message lastMessage = request.messages().get(request.messages().size() - 1);
            boolean waiting = lastMessage.equals(Message.user("stop me"));
            boolean rejectCredentials = lastMessage.equals(Message.user("reject credentials"));
            return subscriber -> subscriber.onSubscribe(new Flow.Subscription() {
                @Override
                public void request(long count) {
                    if (waiting) {
                        subscribed.countDown();
                    } else if (rejectCredentials) {
                        subscriber.onError(new AuthenticationException("User not found"));
                    } else {
                        subscriber.onNext(new ChatChunk("reply", true, Usage.UNKNOWN));
                        subscriber.onComplete();
                    }
                }

                @Override
                public void cancel() {
                    if (waiting) cancelled.countDown();
                }
            });
        }
    }

    private String login() throws Exception {
        return "Bearer " + data("/api/www/auth/login", "", "{\"username\":\"llmrix\",\"password\":\"test-console-password\"}")
                .path("token").asText();
    }

    private JsonNode data(String endpoint, String authorization, String body) throws Exception {
        var result = mvc.perform(post(endpoint).header("Authorization", authorization)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk()).andReturn();
        return json.readTree(result.getResponse().getContentAsString()).path("data");
    }

    private MvcResult start(String admin, String body) throws Exception {
        return mvc.perform(post("/api/www/models/agent/thread/chat/start").header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(request().asyncStarted()).andReturn();
    }

    private void stream(String admin, String body) throws Exception {
        mvc.perform(asyncDispatch(start(admin, body))).andExpect(status().isOk())
                .andExpect(content().string(org.hamcrest.Matchers.containsString("TEXT_BLOCK_DELTA")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("AGENT_END")));
    }
}
