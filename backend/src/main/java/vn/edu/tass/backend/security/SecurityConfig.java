package vn.edu.tass.backend.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.session.SessionRegistry;
import org.springframework.security.core.session.SessionRegistryImpl;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextHolderFilter;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfException;
import org.springframework.security.web.session.HttpSessionEventPublisher;
import vn.edu.tass.backend.payload.dto.ApiErrorResponse;
import vn.edu.tass.backend.repository.UserAccountRepository;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {
    @Value("${tass.security.swagger-public:true}")
    private boolean swaggerPublic;

    @Value("${tass.security.csrf-cookie-secure:false}")
    private boolean csrfCookieSecure;

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public SessionRegistry sessionRegistry() {
        return new SessionRegistryImpl();
    }

    @Bean
    public HttpSessionEventPublisher httpSessionEventPublisher() {
        return new HttpSessionEventPublisher();
    }

    @Bean
    public SecurityContextRepository securityContextRepository() {
        return new HttpSessionSecurityContextRepository();
    }

    @Bean
    public CookieCsrfTokenRepository csrfTokenRepository() {
        CookieCsrfTokenRepository repository = CookieCsrfTokenRepository.withHttpOnlyFalse();
        repository.setCookiePath("/");
        repository.setCookieCustomizer(cookie -> cookie.sameSite("Lax").secure(csrfCookieSecure));
        return repository;
    }

    @Bean
    public TassSessionValidationFilter tassSessionValidationFilter(
        SessionRegistry sessionRegistry,
        UserAccountRepository userAccounts,
        ObjectMapper json
    ) {
        return new TassSessionValidationFilter(sessionRegistry, userAccounts, json);
    }

    @Bean
    public SecurityFilterChain securityFilterChain(
        HttpSecurity http,
        CookieCsrfTokenRepository csrfTokenRepository,
        SecurityContextRepository securityContextRepository,
        TassSessionValidationFilter sessionValidationFilter,
        ObjectMapper json
    ) throws Exception {
        AuthenticationEntryPoint entryPoint = (request, response, authException) -> writeJsonError(
            response,
            json,
            HttpStatus.UNAUTHORIZED,
            "AUTHENTICATION_REQUIRED",
            "Cần đăng nhập để truy cập tài nguyên này."
        );
        AccessDeniedHandler deniedHandler = (request, response, accessDeniedException) -> {
            boolean csrfFailure = accessDeniedException instanceof CsrfException;
            writeJsonError(
                response,
                json,
                HttpStatus.FORBIDDEN,
                csrfFailure ? "CSRF_INVALID" : "ACCESS_DENIED",
                csrfFailure
                    ? "Thiếu hoặc sai mã CSRF token."
                    : "Bạn không có quyền thực hiện thao tác này."
            );
        };

        http
            .httpBasic(AbstractHttpConfigurer::disable)
            .formLogin(AbstractHttpConfigurer::disable)
            .logout(AbstractHttpConfigurer::disable)
            .securityContext(context -> context.securityContextRepository(securityContextRepository))
            .csrf(csrf -> csrf
                .csrfTokenRepository(csrfTokenRepository)
                .csrfTokenRequestHandler(new SpaCsrfTokenRequestHandler())
            )
            .sessionManagement(session -> session
                .sessionCreationPolicy(SessionCreationPolicy.IF_REQUIRED)
                .sessionFixation(fixation -> fixation.changeSessionId())
            )
            .authorizeHttpRequests(auth -> {
                auth.requestMatchers(HttpMethod.GET, "/internal/health", "/api/auth/csrf").permitAll();
                auth.requestMatchers(HttpMethod.POST, "/api/auth/login").permitAll();
                if (swaggerPublic) {
                    auth.requestMatchers(
                        "/swagger-ui.html",
                        "/swagger-ui/**",
                        "/v3/api-docs",
                        "/v3/api-docs/**",
                        "/v3/api-docs.yaml"
                    ).permitAll();
                }
                auth.anyRequest().authenticated();
            })
            .exceptionHandling(exceptions -> exceptions
                .authenticationEntryPoint(entryPoint)
                .accessDeniedHandler(deniedHandler)
            )
            .addFilterAfter(sessionValidationFilter, SecurityContextHolderFilter.class);

        return http.build();
    }

    private static void writeJsonError(
        HttpServletResponse response,
        ObjectMapper json,
        HttpStatus status,
        String code,
        String message
    ) throws IOException {
        response.setStatus(status.value());
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        json.writeValue(response.getWriter(), new ApiErrorResponse(status.getReasonPhrase(), code, message));
    }
}
