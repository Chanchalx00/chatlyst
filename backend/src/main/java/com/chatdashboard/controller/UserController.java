package com.chatdashboard.controller;

import com.chatdashboard.dto.UserDto;
import com.chatdashboard.repository.UserRepository;
import com.chatdashboard.service.PresenceService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;

import java.util.Comparator;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class UserController {

    private final UserRepository userRepository;
    private final PresenceService presenceService;

    public UserController(UserRepository userRepository, PresenceService presenceService) {
        this.userRepository = userRepository;
        this.presenceService = presenceService;
    }

    @GetMapping("/health")
    public ResponseEntity<Map<String, String>> health() {
        return ResponseEntity.ok(Map.of("status", "OK"));
    }

    @GetMapping("/users")
    public ResponseEntity<List<UserDto>> listUsers() {
        List<UserDto> users = userRepository.findAll().stream()
                .map(UserDto::from)
                .sorted(Comparator.comparing(UserDto::isOnline).reversed()
                        .thenComparing(UserDto::getName, String.CASE_INSENSITIVE_ORDER))
                .toList();
        return ResponseEntity.ok(users);
    }

    @PostMapping("/users/heartbeat")
    public ResponseEntity<Map<String, String>> heartbeat(@AuthenticationPrincipal UserDetails principal) {
        presenceService.heartbeat(principal.getUsername());
        return ResponseEntity.ok(Map.of("status", "active"));
    }
}
