package com.llmrix.model.apps.backend.catalog;

import com.llmrix.model.router.spring.boot.properties.LlmRouterProperties;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Component
public class ModelsWebCatalog {

    public record RouteMetadata(String id, String title, String category, String description, int order) {}

    public static final List<RouteMetadata> PRODUCT_ROUTES = List.of(
            new RouteMetadata("general", "General", "chat", "Balanced routing for general-purpose chat", 10),
            new RouteMetadata("reasoning", "Reasoning", "chat", "Routing for complex reasoning tasks", 20),
            new RouteMetadata("code", "Code", "code", "Routing for code generation and review", 30),
            new RouteMetadata("vision", "Vision", "vision", "Routing for image and text understanding", 40),
            new RouteMetadata("multimodal", "Multimodal", "audio", "Routing for audio and video understanding", 50)
    );

    private final LlmRouterProperties llmRouterProperties;

    public ModelsWebCatalog(LlmRouterProperties llmRouterProperties) {
        this.llmRouterProperties = llmRouterProperties;
    }

    public List<Map<String, Object>> productOptions(String defaultRouteId) {
        Map<String, LlmRouterProperties.Route> configuredRoutes =
                llmRouterProperties.getRoutes() != null ? llmRouterProperties.getRoutes() : Map.of();
        List<Map<String, Object>> routeOptions = new ArrayList<>();

        for (RouteMetadata routeMetadata : PRODUCT_ROUTES) {
            LlmRouterProperties.Route route = configuredRoutes.get(routeMetadata.id());
            if (route == null && !configuredRoutes.containsKey(routeMetadata.id())) {
                continue;
            }
            Map<String, Object> routeOption = new LinkedHashMap<>();
            routeOption.put("reference", routeMetadata.id());
            routeOption.put("id", routeMetadata.id());
            routeOption.put("title", routeMetadata.title());
            routeOption.put("category", routeMetadata.category());
            routeOption.put("description", routeMetadata.description());
            routeOption.put("strategy", route != null ? route.getStrategy() : "balanced");
            routeOption.put("candidates", route != null && route.getModels() != null ? route.getModels().size() : 0);
            routeOption.put("isDefault", routeMetadata.id().equals(defaultRouteId));
            routeOption.put("providerName", "llmrix");
            routeOption.put("type", routeMetadata.category());
            routeOptions.add(routeOption);
        }

        if (routeOptions.isEmpty()) {
            configuredRoutes.forEach((id, route) -> {
                Map<String, Object> routeOption = new LinkedHashMap<>();
                routeOption.put("reference", id);
                routeOption.put("id", id);
                routeOption.put("title", id);
                routeOption.put("category", "chat");
                routeOption.put("description", "Route " + id);
                routeOption.put("strategy", route != null ? route.getStrategy() : "balanced");
                routeOption.put("candidates", route != null && route.getModels() != null ? route.getModels().size() : 0);
                routeOption.put("isDefault", id.equals(defaultRouteId));
                routeOption.put("providerName", "llmrix");
                routeOption.put("type", "chat");
                routeOptions.add(routeOption);
            });
        }
        return routeOptions;
    }

    public List<Map<String, Object>> allConfiguredRoutes(String defaultRouteId) {
        Map<String, LlmRouterProperties.Route> configuredRoutes =
                llmRouterProperties.getRoutes() != null ? llmRouterProperties.getRoutes() : Map.of();
        List<Map<String, Object>> routeOptions = new ArrayList<>();
        configuredRoutes.forEach((id, route) -> {
            Map<String, Object> routeOption = new LinkedHashMap<>();
            routeOption.put("id", id);
            routeOption.put("strategy", route != null ? route.getStrategy() : null);
            routeOption.put("isDefault", id.equals(defaultRouteId));
            routeOption.put("candidates", route != null && route.getModels() != null ? route.getModels().size() : 0);
            routeOption.put("product", true);
            PRODUCT_ROUTES.stream().filter(metadata -> metadata.id().equals(id)).findFirst().ifPresent(metadata -> {
                routeOption.put("title", metadata.title());
                routeOption.put("category", metadata.category());
                routeOption.put("description", metadata.description());
            });
            routeOptions.add(routeOption);
        });
        return routeOptions;
    }
}
