# LLMRix Model Applications

- `llmrix-model-frontend` is the React and Vite web console for chat, conversation history, API documentation, API key management, and usage views.
- `llmrix-model-backend` is the Spring Boot service that hosts the console, handles chat and console requests, and exposes the OpenAI-compatible Router API at `/v1`.

## Build and run

From the repository root, build both modules. The backend JAR includes the compiled frontend.

```sh
mvn -pl llmrix-model-apps/llmrix-model-frontend,llmrix-model-apps/llmrix-model-backend -am clean package
java -jar llmrix-model-apps/llmrix-model-backend/target/llmrix-model-backend-1.0.4-exec.jar
```

Before starting the backend, set `LLMRIX_CONSOLE_ADMIN_PASSWORD` through your environment or deployment secret store. Then open the console at `http://localhost:8080` and sign in as `llmrix`. Supply any model provider credentials through external Spring Boot configuration before making model requests.

The console is intended for local, single-administrator use. Chat history, sessions, and console-issued keys are stored in memory. Usage, billing, and wallet data are for demonstration. Each message supports up to four image or text attachments of up to 1 MB each. Select a route that supports vision to send images.
