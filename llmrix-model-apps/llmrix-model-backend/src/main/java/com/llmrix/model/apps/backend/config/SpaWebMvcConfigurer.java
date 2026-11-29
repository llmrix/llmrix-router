package com.llmrix.model.apps.backend.config;

import com.llmrix.model.apps.backend.controller.ModelsWebController;
import com.llmrix.model.router.spring.boot.http.security.ApiKeyVerifier;
import com.llmrix.model.router.spring.boot.http.security.BootstrapApiKeyVerifier;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.Resource;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.springframework.web.servlet.resource.PathResourceResolver;

import java.io.IOException;

@Configuration
public class SpaWebMvcConfigurer implements WebMvcConfigurer {

    private final ModelsWebController modelsWebController;

    public SpaWebMvcConfigurer(ModelsWebController modelsWebController) {
        this.modelsWebController = modelsWebController;
    }

    @Bean
    ApiKeyVerifier consoleApiKeyVerifier(
            @Value("${llmrix.model.router.http.auth.bootstrap-key:}") String bootstrapKey) {
        ApiKeyVerifier bootstrapApiKeyVerifier = bootstrapKey.isBlank() ? key -> false : new BootstrapApiKeyVerifier(bootstrapKey);
        return key -> bootstrapApiKeyVerifier.verify(key) || modelsWebController.verifiesConsoleKey(key);
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new HandlerInterceptor() {
            @Override
            public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler)
                    throws IOException {
                if (modelsWebController.isAuthenticated(request)) {
                    response.setHeader("Cache-Control", "no-store");
                    return true;
                }
                response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                response.setContentType("application/json");
                response.getWriter().write("{\"message\":\"Console login required\"}");
                return false;
            }
        }).addPathPatterns("/api/www/**")
                .excludePathPatterns("/api/www/auth/login", "/api/www/auth/me",
                        "/api/www/models/routes", "/api/www/models/open/overview");
    }

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        registry.addResourceHandler("/**")
                .addResourceLocations("classpath:/static/")
                .resourceChain(true)
                .addResolver(new PathResourceResolver() {
                    @Override
                    protected Resource getResource(String resourcePath, Resource location) throws IOException {
                        Resource requested = location.createRelative(resourcePath);
                        if (requested.exists() && requested.isReadable()) {
                            return requested;
                        }
                        if (resourcePath.isEmpty() || resourcePath.equals("login")
                                || resourcePath.equals("thread") || resourcePath.startsWith("thread/")
                                || resourcePath.startsWith("models/")) {
                            Resource index = location.createRelative("index.html");
                            return index.isReadable() ? index : null;
                        }
                        return null;
                    }
                });
    }
}
