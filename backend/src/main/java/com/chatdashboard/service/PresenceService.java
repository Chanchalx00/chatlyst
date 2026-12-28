package com.chatdashboard.service;

import com.chatdashboard.dto.UserDto;
import com.chatdashboard.entity.User;
import com.chatdashboard.repository.UserRepository;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class PresenceService {

    private final UserRepository userRepository;
    private final SimpMessagingTemplate messagingTemplate;

    // Supports multiple browser tabs per user
    private final ConcurrentHashMap<Long, Set<String>> userSessions = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, Long> sessionToUser = new ConcurrentHashMap<>();

    public PresenceService(UserRepository userRepository, SimpMessagingTemplate messagingTemplate) {
        this.userRepository = userRepository;
        this.messagingTemplate = messagingTemplate;
    }

    @Transactional
    public void resetAllStalePresence() {
        Instant now = Instant.now();
        userRepository.findAll().forEach(u -> {
            if (u.isOnline()) {
                if (u.getCurrentSessionStartedAt() != null) {
                    long elapsed = Math.max(0L, Duration.between(u.getCurrentSessionStartedAt(), now).getSeconds());
                    u.setTotalOnlineSeconds(u.getTotalOnlineSeconds() + elapsed);
                }
                u.setOnline(false);
                u.setCurrentSessionStartedAt(null);
                u.setLastActiveAt(now);
                userRepository.save(u);
            }
        });
    }

    @Transactional
    public void onSessionConnected(String email, String sessionId) {
        userRepository.findByEmailIgnoreCase(email).ifPresent(user -> {
            Long userId = user.getId();
            sessionToUser.put(sessionId, userId);
            Set<String> sessions = userSessions.computeIfAbsent(userId, k -> ConcurrentHashMap.newKeySet());
            boolean wasOffline = sessions.isEmpty();
            sessions.add(sessionId);

            Instant now = Instant.now();
            if (wasOffline || !user.isOnline()) {
                user.setOnline(true);
                user.setCurrentSessionStartedAt(now);
            }
            user.setLastActiveAt(now);
            User saved = userRepository.save(user);
            broadcast(UserDto.from(saved));
        });
    }

    @Transactional
    public void onSessionDisconnected(String sessionId) {
        Long userId = sessionToUser.remove(sessionId);
        if (userId == null) return;

        Set<String> sessions = userSessions.get(userId);
        if (sessions != null) {
            sessions.remove(sessionId);
            if (sessions.isEmpty()) {
                userSessions.remove(userId);
                markUserOffline(userId);
            }
        }
    }

    @Transactional
    public void heartbeat(String email) {
        userRepository.findByEmailIgnoreCase(email).ifPresent(user -> {
            Instant now = Instant.now();
            if (!user.isOnline()) {
                user.setOnline(true);
                user.setCurrentSessionStartedAt(now);
            }
            user.setLastActiveAt(now);
            User saved = userRepository.save(user);
            broadcast(UserDto.from(saved));
        });
    }

    @Transactional
    public void markOfflineByEmail(String email) {
        userRepository.findByEmailIgnoreCase(email).ifPresent(user -> {
            Set<String> sessions = userSessions.remove(user.getId());
            if (sessions != null) {
                sessions.forEach(sessionToUser::remove);
            }
            markUserOffline(user.getId());
        });
    }

    @Transactional
    public void removeUserTracking(Long userId) {
        Set<String> sessions = userSessions.remove(userId);
        if (sessions != null) {
            sessions.forEach(sessionToUser::remove);
        }
    }

    private void markUserOffline(Long userId) {
        userRepository.findById(userId).ifPresent(user -> {
            Instant now = Instant.now();
            if (user.isOnline() && user.getCurrentSessionStartedAt() != null) {
                long elapsed = Math.max(0L, Duration.between(user.getCurrentSessionStartedAt(), now).getSeconds());
                user.setTotalOnlineSeconds(user.getTotalOnlineSeconds() + elapsed);
            }
            user.setOnline(false);
            user.setCurrentSessionStartedAt(null);
            user.setLastActiveAt(now);
            User saved = userRepository.save(user);
            broadcast(UserDto.from(saved));
        });
    }

    private void broadcast(UserDto dto) {
        messagingTemplate.convertAndSend("/topic/presence", dto);
    }
}
