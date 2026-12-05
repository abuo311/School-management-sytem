package com.school.security;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.AuthenticationProvider;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.Arrays;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class WebSecurityConfig {

    private final UserDetailsServiceImpl userDetailsService;
    private final JwtAuthenticationFilter jwtAuthenticationFilter;
    private final SubscriptionAccessFilter subscriptionAccessFilter;

    public WebSecurityConfig(UserDetailsServiceImpl userDetailsService,
            JwtAuthenticationFilter jwtAuthenticationFilter,
            SubscriptionAccessFilter subscriptionAccessFilter) {
        this.userDetailsService = userDetailsService;
        this.jwtAuthenticationFilter = jwtAuthenticationFilter;
        this.subscriptionAccessFilter = subscriptionAccessFilter;
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public AuthenticationProvider authenticationProvider() {
        DaoAuthenticationProvider authProvider = new DaoAuthenticationProvider();
        authProvider.setUserDetailsService(userDetailsService);
        authProvider.setPasswordEncoder(passwordEncoder());
        return authProvider;
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration config) throws Exception {
        return config.getAuthenticationManager();
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .csrf(csrf -> csrf.disable())
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        // CRITICAL: Explicitly allow browser OPTIONS requests to bypass auth checks
                        // entirely
                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        .requestMatchers("/api/auth/**").permitAll()
                        .requestMatchers("/api/paystack/webhook").permitAll()
                        .requestMatchers("/api/subscription/webhook").permitAll()
                        .requestMatchers("/api/admissions/school-info", "/api/admissions/enquiries",
                                "/api/admissions/accounts").permitAll()
                        .requestMatchers("/api/admissions/applications/mine",
                                "/api/admissions/applications/mine/all",
                                "/api/admissions/applications/*/checkout",
                                "/api/admissions/applications/verify").hasRole("APPLICANT")
                        .requestMatchers("/api/admissions/admin/**")
                                .hasAnyRole("SUPER_ADMIN", "ADMIN", "DIRECTOR", "MANAGER")
                        .requestMatchers(HttpMethod.GET, "/api/subscription/plans").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/subscription/plans").hasRole("SUPER_ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/subscription/status").authenticated()
                        .requestMatchers("/api/subscription/**").hasRole("SUPER_ADMIN")
                        .requestMatchers("/api/paystack/status").hasAnyRole("SUPER_ADMIN", "ADMIN", "DIRECTOR", "MANAGER", "BURSAR")
                        .requestMatchers(HttpMethod.GET, "/api/settings", "/api/settings/branding").permitAll()

                        // --- ROLE-BASED ACCESS CONTROL ---

                        // Settings & Global Config: ADMIN and DIRECTOR
                        .requestMatchers("/api/settings/**").hasAnyRole("SUPER_ADMIN", "ADMIN", "DIRECTOR")
                        .requestMatchers("/api/backup/**").hasAnyRole("SUPER_ADMIN", "ADMIN", "DIRECTOR")

                        // Student Management: ADMIN, TEACHER, and BURSAR
                        .requestMatchers("/api/students/**").hasAnyRole("SUPER_ADMIN", "ADMIN", "DIRECTOR", "MANAGER")
                        .requestMatchers("/api/attendance/**").hasAnyRole("SUPER_ADMIN", "ADMIN", "DIRECTOR", "MANAGER", "TEACHER")
                        .requestMatchers("/api/staff-attendance/**").hasAnyRole("SUPER_ADMIN", "ADMIN", "DIRECTOR", "MANAGER")
                        .requestMatchers("/api/lms/**").authenticated()
                        .requestMatchers("/api/dashboard/**").hasAnyRole("SUPER_ADMIN", "ADMIN", "DIRECTOR", "MANAGER", "TEACHER", "BURSAR")
                        .requestMatchers("/api/classes/**", "/api/results/**", "/api/notifications/**")
                        .hasAnyRole("SUPER_ADMIN", "ADMIN", "DIRECTOR", "MANAGER", "TEACHER")
                        .requestMatchers("/api/promotion/**", "/api/debug/**").hasAnyRole("SUPER_ADMIN", "ADMIN", "DIRECTOR", "MANAGER")
                        .requestMatchers("/api/canteen/**").hasAnyRole("SUPER_ADMIN", "ADMIN", "DIRECTOR", "MANAGER", "BURSAR")
                        .requestMatchers("/api/payroll/**").hasAnyRole("SUPER_ADMIN", "ADMIN", "DIRECTOR", "MANAGER", "BURSAR")

                        // Academic Management: ADMIN and TEACHER
                        .requestMatchers("/api/subjects/**")
                        .hasAnyRole("SUPER_ADMIN", "ADMIN", "DIRECTOR", "MANAGER", "TEACHER")
                        .requestMatchers("/api/classes/**")
                        .hasAnyRole("SUPER_ADMIN", "ADMIN", "DIRECTOR", "MANAGER", "TEACHER")
                        .requestMatchers("/api/timetable/**", "/api/lesson-notes/**")
                        .hasAnyRole("SUPER_ADMIN", "ADMIN", "DIRECTOR", "MANAGER", "TEACHER")

                        // Finance/Bursary Management: ADMIN and BURSAR
                        .requestMatchers("/api/fees/**")
                        .hasAnyRole("SUPER_ADMIN", "ADMIN", "DIRECTOR", "MANAGER", "BURSAR")
                        .requestMatchers("/api/paystack/initialize", "/api/paystack/verify")
                        .hasAnyRole("SUPER_ADMIN", "ADMIN", "DIRECTOR", "MANAGER", "BURSAR")
                        .requestMatchers("/api/admissions/applications")
                        .hasRole("APPLICANT")
                        .requestMatchers("/api/payments/**")
                        .hasAnyRole("SUPER_ADMIN", "ADMIN", "DIRECTOR", "MANAGER", "BURSAR")
                        .requestMatchers("/api/expenses/**").hasAnyRole("SUPER_ADMIN", "ADMIN", "DIRECTOR", "MANAGER", "BURSAR")

                        // Teacher/Staff Management: Only ADMIN
                        .requestMatchers("/api/teachers/**").hasAnyRole("SUPER_ADMIN", "ADMIN", "DIRECTOR", "MANAGER")
                        .requestMatchers("/api/non-teaching-staff/**").hasAnyRole("SUPER_ADMIN", "ADMIN", "DIRECTOR", "MANAGER")
                        .requestMatchers(HttpMethod.PUT, "/api/users/change-password").authenticated()
                        .requestMatchers("/api/users/**").hasAnyRole("SUPER_ADMIN", "ADMIN", "DIRECTOR")

                        // --- PROTECT ALL OTHER ROUTES ---
                        .requestMatchers("/api/**").authenticated()
                        .anyRequest().permitAll())
                .authenticationProvider(authenticationProvider())
                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class)
                .addFilterAfter(subscriptionAccessFilter, JwtAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();

        // Using allowed origin patterns to dynamically support all Vercel preview
        // deployment URLs
        configuration.setAllowedOriginPatterns(Arrays.asList(
                "https://school-management-sytem-seven.vercel.app", // Your primary production domain
                "https://school-management-sytem-*.vercel.app", // Wildcard to match ALL your Vercel deployment
                                                                // variations!
                "http://localhost:5173", // Local Vite environment
                "http://localhost:4173", // Local Vite preview environment
                "http://127.0.0.1:4173", // Local Vite preview via loopback address
                "http://localhost:3000", // Local CRA environment
                "http://localhost:8080", // Local CRA environment
                "http://127.0.0.1:8080"

        ));

        // Allowed request types
        configuration.setAllowedMethods(Arrays.asList("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));

        // Comprehensive headers matching typical browser request signatures
        configuration.setAllowedHeaders(Arrays.asList(
                "Authorization",
                "Cache-Control",
                "Content-Type",
                "X-Requested-With",
                "Accept",
                "Origin",
                "Pragma",
                "Expires"));

        configuration.setExposedHeaders(Arrays.asList("Authorization"));
        configuration.setAllowCredentials(true);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }
}