package com.llmrix.model.apps.backend.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.llmrix.model.apps.backend.catalog.ModelsWebCatalog;
import com.llmrix.model.router.core.api.chat.ChatChunk;
import com.llmrix.model.router.core.api.chat.ChatRequest;
import com.llmrix.model.router.core.api.chat.ContentPart;
import com.llmrix.model.router.core.api.chat.ImagePart;
import com.llmrix.model.router.core.api.chat.Message;
import com.llmrix.model.router.core.api.chat.TextPart;
import com.llmrix.model.router.core.engine.RoutedChatModel;
import com.llmrix.model.router.core.engine.RoutedChatModels;
import com.llmrix.model.router.core.exception.AuthenticationException;
import com.spring.boxes.api.ApiResult;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Year;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Flow;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;

@RestController
@RequestMapping("/api/www")
public class ModelsWebController {

    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();

    private final ModelsWebCatalog modelsWebCatalog;
    private final Optional<RoutedChatModels> routedChatModels;

    @Value("${llmrix.model.router.http.enabled:true}")
    private boolean routerHttpEnabled;

    @Value("${llmrix.model.router.default-route:general}")
    private String defaultRouteId;

    @Value("${LLMRIX_CONSOLE_ADMIN_PASSWORD:}")
    private String adminPassword;

    private static final int MAX_ATTACHMENT_BYTES = 1024 * 1024;
    private static final Set<String> IMAGE_TYPES = Set.of("image/png", "image/jpeg", "image/gif", "image/webp");
    private static final Set<String> TEXT_TYPES = Set.of("text/plain", "text/markdown", "text/csv", "application/json");

    private final Map<String, UploadedAttachment> pendingAttachments = new LinkedHashMap<>();
    private final Map<String, ChatRun> activeChatRuns = new ConcurrentHashMap<>();

    // In-memory data store for standalone web console
    private final AtomicLong threadIdSequence = new AtomicLong(100);
    private final AtomicLong messageIdSequence = new AtomicLong(1000);
    private final AtomicLong apiTokenIdSequence = new AtomicLong(1);
    private final AtomicLong usageRecordIdSequence = new AtomicLong(1);

    private final Map<String, ThreadData> threads = new ConcurrentHashMap<>();
    private final List<UsageData> usageRecords = Collections.synchronizedList(new ArrayList<>());
    private final List<TokenData> apiTokens = Collections.synchronizedList(new ArrayList<>());
    private final AtomicLong walletBalanceInCents = new AtomicLong(10000); // $100.00 in cents

    public ModelsWebController(ModelsWebCatalog modelsWebCatalog,
                               Optional<RoutedChatModels> routedChatModels) {
        this.modelsWebCatalog = modelsWebCatalog;
        this.routedChatModels = routedChatModels;
    }

    // ── Admin Auth ───────────────────────────────────────────
    private final AtomicReference<String> adminSessionToken = new AtomicReference<>(null);

    @GetMapping("/auth/me")
    public ApiResult<Map<String, Object>> authMe(HttpServletRequest request) {
        if (!isAuthenticated(request)) {
            return ApiResult.success(null);
        }
        Map<String, Object> user = new LinkedHashMap<>();
        user.put("id", 1);
        user.put("name", "LLMRix Admin");
        user.put("email", "admin@llmrix.com");
        user.put("role", "admin");
        user.put("plan", "ENTERPRISE");
        return ApiResult.success(user);
    }

    @GetMapping("/auth/login")
    public ResponseEntity<Void> redirectToLoginPage(HttpServletRequest request) {
        return ResponseEntity.status(HttpStatus.SEE_OTHER)
                .location(URI.create(request.getContextPath() + "/login"))
                .build();
    }

    @PostMapping("/auth/login")
    public ApiResult<Map<String, Object>> login(@RequestBody Map<String, Object> requestBody) {
        String username = requestBody.get("username") instanceof String value ? value : "";
        String password = requestBody.get("password") instanceof String value ? value : "";
        if ("llmrix".equalsIgnoreCase(username.trim()) && StringUtils.hasText(adminPassword)
                && MessageDigest.isEqual(adminPassword.getBytes(StandardCharsets.UTF_8),
                password.getBytes(StandardCharsets.UTF_8))) {
            String token = "admin-session-" + UUID.randomUUID().toString().replace("-", "");
            adminSessionToken.set(token);
            Map<String, Object> responseBody = new LinkedHashMap<>();
            responseBody.put("token", token);
            responseBody.put("userId", 1);
            responseBody.put("name", "LLMRix Admin");
            responseBody.put("email", "admin@llmrix.com");
            responseBody.put("role", "admin");
            return ApiResult.success(responseBody);
        }
        return ApiResult.failure("Invalid credentials");
    }

    @PostMapping("/auth/logout")
    public ApiResult<Boolean> logout(HttpServletRequest request) {
        String current = adminSessionToken.get();
        if (current != null && ("Bearer " + current).equals(request.getHeader("Authorization"))) {
            adminSessionToken.compareAndSet(current, null);
        }
        return ApiResult.success(true);
    }

    public boolean isAuthenticated(HttpServletRequest request) {
        String current = adminSessionToken.get();
        return current != null && ("Bearer " + current).equals(request.getHeader("Authorization"));
    }

    public boolean verifiesConsoleKey(String key) {
        synchronized (apiTokens) {
            return apiTokens.stream().anyMatch(token -> "active".equals(token.status) && token.token.equals(key));
        }
    }

    // ── Thread / Conversation ─────────────────────────────────
    @PostMapping("/models/thread/create")
    public ApiResult<Map<String, Object>> createThread(@RequestBody Map<String, Object> requestBody) {
        String title = (String) requestBody.getOrDefault("title", "New Chat");
        if (!StringUtils.hasText(title)) title = "New Chat";
        long id = threadIdSequence.incrementAndGet();
        String threadId = "thread_" + id;
        long now = System.currentTimeMillis();
        ThreadData threadData = new ThreadData(id, threadId, title, now, now, Collections.synchronizedList(new ArrayList<>()));
        threads.put(threadId, threadData);

        Map<String, Object> responseBody = new LinkedHashMap<>();
        responseBody.put("id", id);
        responseBody.put("threadId", threadId);
        responseBody.put("title", title);
        responseBody.put("createdAt", now);
        responseBody.put("updatedAt", now);
        return ApiResult.success(responseBody);
    }

    @PostMapping("/models/thread/queryList")
    public ApiResult<List<Map<String, Object>>> queryThreadList(@RequestBody(required = false) Map<String, Object> requestBody) {
        List<Map<String, Object>> results = new ArrayList<>();
        List<ThreadData> sortedThreads = new ArrayList<>(threads.values());
        sortedThreads.sort((a, b) -> Long.compare(b.updatedAt, a.updatedAt));
        for (ThreadData threadData : sortedThreads) {
            Map<String, Object> entry = new LinkedHashMap<>();
            entry.put("id", threadData.id);
            entry.put("threadId", threadData.threadId);
            entry.put("title", threadData.title);
            entry.put("createdAt", threadData.createdAt);
            entry.put("updatedAt", threadData.updatedAt);
            results.add(entry);
        }
        return ApiResult.success(results);
    }

    @PostMapping("/models/thread/deleteById")
    public ApiResult<Boolean> deleteThread(@RequestBody Map<String, Object> requestBody) {
        String threadId = (String) requestBody.get("threadId");
        if (threadId != null) {
            chatStop(requestBody);
            threads.remove(threadId);
        }
        return ApiResult.success(true);
    }

    @PostMapping("/chat/thread/messages")
    public ApiResult<Map<String, Object>> threadMessages(@RequestBody Map<String, Object> requestBody) {
        String threadId = (String) requestBody.get("threadId");
        ThreadData threadData = threadId != null ? threads.get(threadId) : null;
        List<Map<String, Object>> messages = new ArrayList<>();
        if (threadData != null) {
            synchronized (threadData.messages) {
                for (MessageData messageData : threadData.messages) {
                    Map<String, Object> entry = new LinkedHashMap<>();
                    entry.put("id", messageData.id);
                    entry.put("threadId", threadId);
                    entry.put("role", messageData.role);
                    entry.put("content", messageData.content);
                    entry.put("createdAt", messageData.createdAt);
                    messages.add(entry);
                }
            }
        }
        Map<String, Object> responseBody = new LinkedHashMap<>();
        responseBody.put("messages", messages);
        responseBody.put("hasMore", false);
        return ApiResult.success(responseBody);
    }

    // ── Routes & Overview ─────────────────────────────────────
    @GetMapping("/models/routes")
    public ApiResult<List<Map<String, Object>>> listRoutes() {
        return ApiResult.success(modelsWebCatalog.productOptions(defaultRouteId));
    }

    @GetMapping("/models/open/overview")
    public ApiResult<Map<String, Object>> openOverview(HttpServletRequest request) {
        String origin = resolvePublicOrigin(request);
        String baseUrl = origin + request.getContextPath() + "/v1";

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("product", "LLMRix Router");
        result.put("tagline", "Production-grade multi-model routing and orchestration platform.");
        result.put("httpEnabled", routerHttpEnabled);
        result.put("baseUrl", baseUrl);
        result.put("defaultRoute", defaultRouteId);
        result.put("authHeader", "Authorization: Bearer <sk-...>");
        result.put("endpoints", List.of(
                Map.of("method", "GET", "path", "/models", "desc", "List configured routes"),
                Map.of("method", "POST", "path", "/chat/completions", "desc", "OpenAI-compatible chat with SSE streaming"),
                Map.of("method", "POST", "path", "/embeddings", "desc", "Create embeddings"),
                Map.of("method", "POST", "path", "/responses", "desc", "Core subset of the Responses API")
        ));
        result.put("routes", modelsWebCatalog.allConfiguredRoutes(defaultRouteId));
        result.put("productRoutes", modelsWebCatalog.productOptions(defaultRouteId));
        result.put("notes", List.of(
                "Set the model field to a configured route ID, such as general, reasoning, or code.",
                "The Router selects, retries, and falls back across provider models according to the route policy."
        ));
        return ApiResult.success(result);
    }

    @PostMapping(value = "/chat/message/attachment", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResult<Map<String, Object>> uploadAttachment(@RequestParam("file") MultipartFile file) throws IOException {
        String mediaType = file.getContentType();
        if (file.isEmpty() || file.getSize() > MAX_ATTACHMENT_BYTES || mediaType == null
                || (!IMAGE_TYPES.contains(mediaType) && !TEXT_TYPES.contains(mediaType))) {
            return ApiResult.failure("Upload a supported image or text file of at most 1 MB");
        }
        String id = UUID.randomUUID().toString();
        String name = Optional.ofNullable(file.getOriginalFilename()).orElse("attachment");
        byte[] bytes = file.getBytes();
        ContentPart part = IMAGE_TYPES.contains(mediaType)
                ? new ImagePart("data:" + mediaType + ";base64," + Base64.getEncoder().encodeToString(bytes))
                : new TextPart("Attachment: " + name + "\n" + new String(bytes, StandardCharsets.UTF_8));
        synchronized (pendingAttachments) {
            if (pendingAttachments.size() >= 32) {
                pendingAttachments.remove(pendingAttachments.keySet().iterator().next());
            }
            pendingAttachments.put(id, new UploadedAttachment(name, part));
        }
        return ApiResult.success(Map.of("fileId", id, "fileName", name, "mediaType", mediaType, "size", file.getSize()));
    }

    private List<UploadedAttachment> takeAttachments(List<?> files) {
        if (files.size() > 4) throw new IllegalArgumentException("At most four attachments are allowed");
        synchronized (pendingAttachments) {
            List<String> ids = new ArrayList<>();
            List<UploadedAttachment> uploads = new ArrayList<>();
            for (Object file : files) {
                if (!(file instanceof Map<?, ?> item) || !(item.get("fileId") instanceof String id)
                        || ids.contains(id) || !pendingAttachments.containsKey(id)) {
                    throw new IllegalArgumentException("Attachment unavailable. Upload it again.");
                }
                ids.add(id);
                uploads.add(pendingAttachments.get(id));
            }
            ids.forEach(pendingAttachments::remove);
            return uploads;
        }
    }

    // ── Chat Stream (SSE) ─────────────────────────────────────
    @PostMapping(value = "/models/agent/thread/chat/start", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter chatStart(@RequestBody Map<String, Object> requestBody, HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-cache");
        response.setHeader("X-Accel-Buffering", "no");

        String threadId = (String) requestBody.get("threadId");
        String content = requestBody.get("content") instanceof String value ? value : "";
        String modelId = (String) requestBody.get("modelId");
        String route = StringUtils.hasText(modelId) ? modelId : defaultRouteId;
        ThreadData thread = threadId == null ? null : threads.get(threadId);
        SseEmitter emitter = new SseEmitter(180_000L);
        List<?> files = requestBody.get("files") instanceof List<?> supplied ? supplied : List.of();
        if (thread == null || (!StringUtils.hasText(content) && files.isEmpty())) {
            return chatError(emitter, "An existing thread and a message are required");
        }
        if (routedChatModels.isEmpty() || !routedChatModels.get().routeIds().contains(route)) {
            return chatError(emitter, "Chat route unavailable: " + route);
        }

        ChatRun chatRun = new ChatRun(emitter);
        if (activeChatRuns.putIfAbsent(threadId, chatRun) != null) {
            return chatError(emitter, "A response is already in progress");
        }
        List<UploadedAttachment> uploads;
        try {
            uploads = takeAttachments(files);
        } catch (IllegalArgumentException error) {
            activeChatRuns.remove(threadId, chatRun);
            return chatError(emitter, error.getMessage());
        }
        List<ContentPart> parts = new ArrayList<>();
        if (StringUtils.hasText(content)) parts.add(new TextPart(content));
        uploads.forEach(upload -> parts.add(upload.part()));
        String display = uploads.isEmpty() ? content : content + "\n[Attachments: "
                + String.join(", ", uploads.stream().map(UploadedAttachment::name).toList()) + "]";
        Runnable cleanup = () -> {
            activeChatRuns.remove(threadId, chatRun);
            chatRun.cancel();
        };
        emitter.onCompletion(cleanup);
        emitter.onTimeout(cleanup);
        emitter.onError(error -> cleanup.run());

        ChatRequest request;
        synchronized (thread.messages) {
            thread.messages.add(new MessageData(messageIdSequence.incrementAndGet(), "user", display, System.currentTimeMillis(),
                    Message.user(parts.toArray(ContentPart[]::new))));
            thread.updatedAt = System.currentTimeMillis();
            request = ChatRequest.builder().messages(thread.messages.stream()
                    .map(MessageData::modelMessage)
                    .toList()).build();
        }

        CompletableFuture.runAsync(() -> {
            try {
                RoutedChatModel model = routedChatModels.orElseThrow().get(route);
                model.stream(request).subscribe(new Flow.Subscriber<ChatChunk>() {
                    private final StringBuilder reply = new StringBuilder();

                    @Override
                    public void onSubscribe(Flow.Subscription subscription) {
                        if (chatRun.subscription.compareAndSet(null, subscription)) {
                            subscription.request(Long.MAX_VALUE);
                        } else {
                            subscription.cancel();
                        }
                    }

                    @Override
                    public void onNext(ChatChunk chunk) {
                        if (!chunk.text().isEmpty()) {
                            reply.append(chunk.text());
                            if (!sendSse(emitter, Map.of("type", "TEXT_BLOCK_DELTA", "delta", chunk.text()))) {
                                cleanup.run();
                                emitter.complete();
                            }
                        }
                    }

                    @Override
                    public void onError(Throwable error) {
                        if (activeChatRuns.remove(threadId, chatRun)) {
                            chatError(emitter, error);
                        }
                    }

                    @Override
                    public void onComplete() {
                        activeChatRuns.computeIfPresent(threadId, (id, active) -> {
                            if (active != chatRun) return active;
                            finishChat(thread, reply.toString(), route);
                            return null;
                        });
                        if (chatRun.subscription.get() != ChatRun.CANCELLED) {
                            sendSse(emitter, Map.of("type", "AGENT_END"));
                            emitter.complete();
                        }
                    }
                });
            } catch (RuntimeException error) {
                if (activeChatRuns.remove(threadId, chatRun)) {
                    chatError(emitter, error);
                }
            }
        });
        return emitter;
    }

    private static void chatError(SseEmitter emitter, Throwable error) {
        if (error instanceof AuthenticationException) {
            sendSse(emitter, Map.of(
                    "type", "ERROR",
                    "code", "UPSTREAM_AUTHENTICATION_FAILED",
                    "message", "The model provider rejected the backend credentials. Check the provider credentials in the external configuration."
            ));
            emitter.complete();
            return;
        }
        chatError(emitter, Optional.ofNullable(error.getMessage()).orElse("Chat failed"));
    }

    private static SseEmitter chatError(SseEmitter emitter, String message) {
        sendSse(emitter, Map.of("type", "ERROR", "message", message));
        emitter.complete();
        return emitter;
    }

    private void finishChat(ThreadData threadData, String replyText, String route) {
        if (threadData != null && StringUtils.hasText(replyText)) {
            threadData.messages.add(new MessageData(messageIdSequence.incrementAndGet(), "assistant", replyText, System.currentTimeMillis(),
                    Message.assistant(replyText)));
            threadData.updatedAt = System.currentTimeMillis();
        }
        // Record usage
        usageRecords.add(new UsageData(
                usageRecordIdSequence.incrementAndGet(),
                route,
                15,
                replyText.length(),
                0.0001,
                0.0002,
                "success",
                85,
                System.currentTimeMillis()
        ));
        walletBalanceInCents.addAndGet(-1); // deduct 1 cent
    }

    @PostMapping("/models/agent/thread/chat/stop")
    public ApiResult<Boolean> chatStop(@RequestBody Map<String, Object> requestBody) {
        String threadId = (String) requestBody.get("threadId");
        ChatRun chatRun = threadId == null ? null : activeChatRuns.remove(threadId);
        if (chatRun == null) return ApiResult.success(false);
        chatRun.cancel();
        chatRun.emitter.complete();
        return ApiResult.success(true);
    }

    // ── Billing & Wallet ──────────────────────────────────────
    @GetMapping("/models/billing/summary")
    public ApiResult<Map<String, Object>> billingSummary() {
        double balanceInDollars = walletBalanceInCents.get() / 100.0;
        Map<String, Object> responseBody = new LinkedHashMap<>();
        responseBody.put("balance", String.format("%.2f", balanceInDollars));
        responseBody.put("totalDepositAmount", "100.00");
        responseBody.put("totalExpenseAmount", String.format("%.2f", Math.max(0, 100.0 - balanceInDollars)));
        responseBody.put("chatConsumeAmount", "0.01");
        return ApiResult.success(responseBody);
    }

    @PostMapping("/wallet/queryStats")
    public ApiResult<Map<String, Object>> walletStats() {
        double balanceInDollars = walletBalanceInCents.get() / 100.0;
        Map<String, Object> responseBody = new LinkedHashMap<>();
        responseBody.put("balance", String.format("%.2f", balanceInDollars));
        responseBody.put("totalDepositAmount", "100.00");
        responseBody.put("totalExpenseAmount", String.format("%.2f", Math.max(0, 100.0 - balanceInDollars)));
        return ApiResult.success(responseBody);
    }

    @PostMapping("/wallet/expense/queryList")
    public ApiResult<List<Map<String, Object>>> walletExpenses() {
        return ApiResult.success(List.of());
    }

    @PostMapping("/wallet/deposit/create")
    public ApiResult<Map<String, Object>> walletDeposit(@RequestBody Map<String, Object> requestBody) {
        Number amount = (Number) requestBody.getOrDefault("amount", 10);
        walletBalanceInCents.addAndGet((long) (amount.doubleValue() * 100));
        Map<String, Object> responseBody = new LinkedHashMap<>();
        responseBody.put("id", 1);
        responseBody.put("amount", amount);
        responseBody.put("status", "success");
        return ApiResult.success(responseBody);
    }

    // ── Model Usage ───────────────────────────────────────────
    @PostMapping("/model/usage/summary")
    public ApiResult<Map<String, Object>> modelUsageSummary(@RequestBody(required = false) Map<String, Object> requestBody) {
        int year = Year.now().getValue();
        if (requestBody != null && requestBody.get("year") instanceof Number requestedYear) year = requestedYear.intValue();

        Map<String, Object> total = new LinkedHashMap<>();
        total.put("calls", usageRecords.size());
        total.put("tokensInput", usageRecords.stream().mapToInt(usageRecord -> usageRecord.tokensInput).sum());
        total.put("tokensOutput", usageRecords.stream().mapToInt(usageRecord -> usageRecord.tokensOutput).sum());
        total.put("priceTotal", usageRecords.size() * 0.0003);

        Map<String, Object> responseBody = new LinkedHashMap<>();
        responseBody.put("year", year);
        responseBody.put("totalUsage", total);
        responseBody.put("modelUsage", List.of());
        responseBody.put("dailyUsage", List.of());
        return ApiResult.success(responseBody);
    }

    @PostMapping("/model/usage/list")
    public ApiResult<List<Map<String, Object>>> modelUsageList(@RequestBody(required = false) Map<String, Object> requestBody) {
        List<Map<String, Object>> results = new ArrayList<>();
        synchronized (usageRecords) {
            for (UsageData usageRecord : usageRecords) {
                Map<String, Object> entry = new LinkedHashMap<>();
                entry.put("id", usageRecord.id);
                entry.put("modelName", usageRecord.modelName);
                entry.put("tokensInput", usageRecord.tokensInput);
                entry.put("tokensOutput", usageRecord.tokensOutput);
                entry.put("priceInput", usageRecord.priceInput);
                entry.put("priceOutput", usageRecord.priceOutput);
                entry.put("status", usageRecord.status);
                entry.put("latencyMs", usageRecord.latencyMs);
                entry.put("createdAt", usageRecord.createdAt);
                results.add(entry);
            }
        }
        return ApiResult.success(results);
    }

    // ── API Tokens ────────────────────────────────────────────
    @GetMapping("/token/list")
    public ApiResult<List<Map<String, Object>>> tokenList() {
        List<Map<String, Object>> results = new ArrayList<>();
        synchronized (apiTokens) {
            for (TokenData apiToken : apiTokens) {
                Map<String, Object> entry = new LinkedHashMap<>();
                entry.put("id", apiToken.id);
                entry.put("name", apiToken.name);
                entry.put("introduce", apiToken.introduce);
                entry.put("token", apiToken.token);
                entry.put("status", apiToken.status);
                entry.put("createdAt", apiToken.createdAt);
                results.add(entry);
            }
        }
        return ApiResult.success(results);
    }

    @PostMapping("/token/create")
    public ApiResult<Map<String, Object>> tokenCreate(@RequestBody Map<String, Object> requestBody) {
        String name = (String) requestBody.getOrDefault("name", "New Key");
        String introduce = (String) requestBody.getOrDefault("introduce", "");
        TokenData apiToken = new TokenData(
                apiTokenIdSequence.getAndIncrement(),
                name,
                introduce,
                "sk-llmrix-" + UUID.randomUUID().toString().replace("-", ""),
                "active",
                System.currentTimeMillis()
        );
        apiTokens.add(apiToken);
        Map<String, Object> responseBody = new LinkedHashMap<>();
        responseBody.put("id", apiToken.id);
        responseBody.put("name", apiToken.name);
        responseBody.put("token", apiToken.token);
        responseBody.put("status", apiToken.status);
        responseBody.put("createdAt", apiToken.createdAt);
        return ApiResult.success(responseBody);
    }

    @PostMapping("/token/delete")
    public ApiResult<Boolean> tokenDelete(@RequestBody Map<String, Object> requestBody) {
        List<?> ids = (List<?>) requestBody.get("ids");
        if (ids != null) {
            apiTokens.removeIf(apiToken -> ids.contains((int) apiToken.id) || ids.contains((long) apiToken.id));
        }
        return ApiResult.success(true);
    }

    @PostMapping("/token/toggle")
    public ApiResult<Boolean> tokenToggle(@RequestBody Map<String, Object> requestBody) {
        List<?> ids = (List<?>) requestBody.get("ids");
        String status = (String) requestBody.getOrDefault("status", "active");
        if (ids != null) {
            apiTokens.forEach(apiToken -> {
                if (ids.contains((int) apiToken.id) || ids.contains((long) apiToken.id)) {
                    apiToken.status = status;
                }
            });
        }
        return ApiResult.success(true);
    }

    private static String resolvePublicOrigin(HttpServletRequest request) {
        String protocol = request.getHeader("X-Forwarded-Proto");
        String host = request.getHeader("X-Forwarded-Host");
        if (!StringUtils.hasText(host)) host = request.getHeader("Host");
        if (!StringUtils.hasText(host)) {
            return request.getScheme() + "://" + request.getServerName()
                    + (request.getServerPort() > 0 && request.getServerPort() != 80 && request.getServerPort() != 443
                    ? ":" + request.getServerPort() : "");
        }
        if (!StringUtils.hasText(protocol)) protocol = request.getScheme();
        return protocol + "://" + host;
    }

    private static boolean sendSse(SseEmitter emitter, Map<String, Object> data) {
        try {
            emitter.send(SseEmitter.event().data(OBJECT_MAPPER.writeValueAsString(data), MediaType.TEXT_PLAIN));
            return true;
        } catch (IOException | IllegalStateException ignored) {
            return false;
        }
    }

    private static final class ChatRun {
        private static final Flow.Subscription CANCELLED = new Flow.Subscription() {
            public void request(long count) {
            }

            public void cancel() {
            }
        };
        final SseEmitter emitter;
        final AtomicReference<Flow.Subscription> subscription = new AtomicReference<>();

        ChatRun(SseEmitter emitter) {
            this.emitter = emitter;
        }

        void cancel() {
            Flow.Subscription current = subscription.getAndSet(CANCELLED);
            if (current != null) current.cancel();
        }
    }

    private static class ThreadData {
        long id;
        String threadId;
        String title;
        long createdAt;
        volatile long updatedAt;
        final List<MessageData> messages;

        ThreadData(long id, String threadId, String title, long createdAt, long updatedAt, List<MessageData> messages) {
            this.id = id;
            this.threadId = threadId;
            this.title = title;
            this.createdAt = createdAt;
            this.updatedAt = updatedAt;
            this.messages = messages;
        }
    }

    private record UploadedAttachment(String name, ContentPart part) {
    }

    private record MessageData(long id, String role, String content, long createdAt, Message modelMessage) {
    }

    private record UsageData(long id, String modelName, int tokensInput, int tokensOutput, double priceInput,
                             double priceOutput, String status, long latencyMs, long createdAt) {
    }

    private static class TokenData {
        long id;
        String name;
        String introduce;
        String token;
        volatile String status;
        long createdAt;

        TokenData(long id, String name, String introduce, String token, String status, long createdAt) {
            this.id = id;
            this.name = name;
            this.introduce = introduce;
            this.token = token;
            this.status = status;
            this.createdAt = createdAt;
        }
    }
}
