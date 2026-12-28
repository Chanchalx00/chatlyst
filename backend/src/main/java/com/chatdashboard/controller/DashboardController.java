package com.chatdashboard.controller;

import com.chatdashboard.dto.DashboardStatsDto;
import com.chatdashboard.entity.MessageType;
import com.chatdashboard.repository.ChatGroupRepository;
import com.chatdashboard.repository.ChatMessageRepository;
import com.chatdashboard.repository.UserRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/dashboard")
@PreAuthorize("hasRole('ADMIN')")
public class DashboardController {

    private final UserRepository userRepository;
    private final ChatGroupRepository groupRepository;
    private final ChatMessageRepository messageRepository;

    public DashboardController(
            UserRepository userRepository,
            ChatGroupRepository groupRepository,
            ChatMessageRepository messageRepository
    ) {
        this.userRepository = userRepository;
        this.groupRepository = groupRepository;
        this.messageRepository = messageRepository;
    }

    @GetMapping("/stats")
    public ResponseEntity<DashboardStatsDto> getStats() {
        return ResponseEntity.ok(new DashboardStatsDto(
                userRepository.count(),
                userRepository.countByOnlineTrue(),
                groupRepository.count(),
                messageRepository.count(),
                messageRepository.countByTypeNot(MessageType.TEXT)
        ));
    }
}
