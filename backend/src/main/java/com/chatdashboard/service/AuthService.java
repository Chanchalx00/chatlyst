package com.chatdashboard.service;

import com.chatdashboard.dto.AuthResponse;
import com.chatdashboard.dto.LoginRequest;
import com.chatdashboard.dto.RegisterRequest;
import com.chatdashboard.dto.UserDto;
import com.chatdashboard.entity.ChatGroup;
import com.chatdashboard.entity.GroupMember;
import com.chatdashboard.entity.Role;
import com.chatdashboard.entity.User;
import com.chatdashboard.exception.ApiException;
import com.chatdashboard.repository.ChatGroupRepository;
import com.chatdashboard.repository.GroupMemberRepository;
import com.chatdashboard.repository.UserRepository;
import com.chatdashboard.security.JwtService;
import com.google.api.client.googleapis.auth.oauth2.GoogleIdToken;
import com.google.api.client.googleapis.auth.oauth2.GoogleIdTokenVerifier;
import com.google.api.client.http.javanet.NetHttpTransport;
import com.google.api.client.json.gson.GsonFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Collections;
import java.util.Optional;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final ChatGroupRepository groupRepository;
    private final GroupMemberRepository groupMemberRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuthenticationManager authenticationManager;
    private final JwtService jwtService;
    private final PresenceService presenceService;
    private final String googleClientId;

    public AuthService(
            UserRepository userRepository,
            ChatGroupRepository groupRepository,
            GroupMemberRepository groupMemberRepository,
            PasswordEncoder passwordEncoder,
            AuthenticationManager authenticationManager,
            JwtService jwtService,
            PresenceService presenceService,
            @Value("${app.google.client-id:}") String googleClientId
    ) {
        this.userRepository = userRepository;
        this.groupRepository = groupRepository;
        this.groupMemberRepository = groupMemberRepository;
        this.passwordEncoder = passwordEncoder;
        this.authenticationManager = authenticationManager;
        this.jwtService = jwtService;
        this.presenceService = presenceService;
        this.googleClientId = googleClientId != null ? googleClientId.trim() : "";
    }

    @Transactional
    public AuthResponse register(RegisterRequest req) {
        String email = req.getEmail().trim().toLowerCase();
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw new ApiException(HttpStatus.CONFLICT, "An account with this email already exists.");
        }

        // Public signup always creates a standard USER role
        User user = new User(
                req.getName().trim(),
                email,
                passwordEncoder.encode(req.getPassword()),
                Role.USER
        );
        user.setLastActiveAt(Instant.now());
        User saved = userRepository.save(user);

        addToGeneralGroupIfPresent(saved);

        String token = jwtService.generateToken(saved);
        return new AuthResponse(token, UserDto.from(saved));
    }

    @Transactional
    public AuthResponse login(LoginRequest req) {
        String email = req.getEmail().trim().toLowerCase();

        Optional<User> existing = userRepository.findByEmailIgnoreCase(email);
        if (existing.isPresent() && existing.get().getPasswordHash() == null && existing.get().getGoogleId() != null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "This account uses Google Sign-In. Please click Continue with Google.");
        }

        authenticationManager.authenticate(new UsernamePasswordAuthenticationToken(email, req.getPassword()));

        User user = existing
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Invalid email or password."));

        user.setLastActiveAt(Instant.now());
        User saved = userRepository.save(user);

        String token = jwtService.generateToken(saved);
        return new AuthResponse(token, UserDto.from(saved));
    }

    @Transactional
    public AuthResponse loginWithGoogle(String credential) {
        if (googleClientId.isEmpty()) {
            throw new ApiException(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "Google Sign-In is not configured on the backend. Set GOOGLE_CLIENT_ID and restart."
            );
        }
        if (credential == null || credential.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Google credential token is required.");
        }

        GoogleIdTokenVerifier verifier = new GoogleIdTokenVerifier.Builder(
                new NetHttpTransport(),
                GsonFactory.getDefaultInstance()
        )
                .setAudience(Collections.singletonList(googleClientId))
                .build();

        GoogleIdToken idToken;
        try {
            idToken = verifier.verify(credential.trim());
        } catch (Exception ex) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Failed to verify Google token.");
        }

        if (idToken == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid or expired Google credential.");
        }

        GoogleIdToken.Payload payload = idToken.getPayload();
        String email = payload.getEmail();
        Boolean emailVerified = payload.getEmailVerified();
        String googleId = payload.getSubject();
        String name = (String) payload.get("name");
        String picture = (String) payload.get("picture");

        if (email == null || email.isBlank()) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Google account did not return an email address.");
        }
        if (!Boolean.TRUE.equals(emailVerified)) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Google email address is not verified.");
        }

        String normalizedEmail = email.trim().toLowerCase();

        User user = userRepository.findByGoogleId(googleId)
                .orElseGet(() -> userRepository.findByEmailIgnoreCase(normalizedEmail).orElse(null));

        if (user == null) {
            user = new User();
            user.setName(name != null && !name.isBlank() ? name.trim() : normalizedEmail.split("@")[0]);
            user.setEmail(normalizedEmail);
            user.setGoogleId(googleId);
            user.setAvatarUrl(picture);
            user.setRole(Role.USER);
            user.setLastActiveAt(Instant.now());
            user = userRepository.save(user);
            addToGeneralGroupIfPresent(user);
        } else {
            if (user.getGoogleId() == null) user.setGoogleId(googleId);
            if (picture != null && !picture.isBlank()) user.setAvatarUrl(picture);
            user.setLastActiveAt(Instant.now());
            user = userRepository.save(user);
        }

        String token = jwtService.generateToken(user);
        return new AuthResponse(token, UserDto.from(user));
    }

    public void logout(String email) {
        if (email != null && !email.isBlank()) {
            presenceService.markOfflineByEmail(email);
        }
    }

    private void addToGeneralGroupIfPresent(User user) {
        groupRepository.findAll().stream()
                .filter(g -> "General".equalsIgnoreCase(g.getName()))
                .findFirst()
                .ifPresent(general -> addMemberIfMissing(general, user));
    }

    private void addMemberIfMissing(ChatGroup group, User user) {
        if (!groupMemberRepository.existsByGroupIdAndUserId(group.getId(), user.getId())) {
            groupMemberRepository.save(new GroupMember(group, user, false));
        }
    }
}
