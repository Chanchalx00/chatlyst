package com.chatdashboard.config;

import com.chatdashboard.entity.*;
import com.chatdashboard.repository.ChatGroupRepository;
import com.chatdashboard.repository.ChatMessageRepository;
import com.chatdashboard.repository.GroupMemberRepository;
import com.chatdashboard.repository.UserRepository;
import com.chatdashboard.service.PresenceService;
import org.springframework.boot.CommandLineRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.time.Instant;

@Component
public class DataInitializer implements CommandLineRunner {

    private final UserRepository userRepository;
    private final ChatGroupRepository groupRepository;
    private final GroupMemberRepository memberRepository;
    private final ChatMessageRepository messageRepository;
    private final PasswordEncoder passwordEncoder;
    private final PresenceService presenceService;
    private final JdbcTemplate jdbcTemplate;

    public DataInitializer(
            UserRepository userRepository,
            ChatGroupRepository groupRepository,
            GroupMemberRepository memberRepository,
            ChatMessageRepository messageRepository,
            PasswordEncoder passwordEncoder,
            PresenceService presenceService,
            JdbcTemplate jdbcTemplate
    ) {
        this.userRepository = userRepository;
        this.groupRepository = groupRepository;
        this.memberRepository = memberRepository;
        this.messageRepository = messageRepository;
        this.passwordEncoder = passwordEncoder;
        this.presenceService = presenceService;
        this.jdbcTemplate = jdbcTemplate;
    }

    @Override
    public void run(String... args) {
        // Hibernate ddl-auto=update does not relax an existing NOT NULL column in MySQL.
        // Ensure Google-only users can be created with a null password_hash.
        try {
            jdbcTemplate.execute("ALTER TABLE users MODIFY COLUMN password_hash VARCHAR(255) NULL");
        } catch (Exception ignored) {
            // Already nullable or running against a non-MySQL dialect
        }

        // Clear any stale online flags left behind if the server stopped abruptly
        presenceService.resetAllStalePresence();

        User admin = userRepository.findByEmailIgnoreCase("admin@chatlyst.local")
                .orElseGet(() -> userRepository.save(new User(
                        "System Admin",
                        "admin@chatlyst.local",
                        passwordEncoder.encode("admin123"),
                        Role.ADMIN
                )));

        User demoUser = userRepository.findByEmailIgnoreCase("user@chatlyst.local")
                .orElseGet(() -> userRepository.save(new User(
                        "Demo User",
                        "user@chatlyst.local",
                        passwordEncoder.encode("user123"),
                        Role.USER
                )));

        if (groupRepository.count() == 0) {
            ChatGroup general = groupRepository.save(new ChatGroup(
                    "General",
                    "Welcome room for all team members. Share updates and media files here.",
                    admin
            ));
            memberRepository.save(new GroupMember(general, admin, true));
            memberRepository.save(new GroupMember(general, demoUser, false));

            ChatMessage welcome = new ChatMessage();
            welcome.setGroup(general);
            welcome.setSender(admin);
            welcome.setType(MessageType.TEXT);
            welcome.setContent("Welcome to Chatlyst! Create groups, chat in real time, share media files, and track online status here.");
            welcome.setCreatedAt(Instant.now());
            messageRepository.save(welcome);
        }
    }
}
