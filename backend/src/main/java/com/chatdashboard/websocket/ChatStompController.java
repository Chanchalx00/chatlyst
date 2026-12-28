package com.chatdashboard.websocket;

import com.chatdashboard.dto.SendMessageRequest;
import com.chatdashboard.entity.User;
import com.chatdashboard.repository.UserRepository;
import com.chatdashboard.service.MessageService;
import com.chatdashboard.service.PresenceService;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.stereotype.Controller;

import java.security.Principal;

@Controller
public class ChatStompController {

    private final MessageService messageService;
    private final PresenceService presenceService;
    private final UserRepository userRepository;

    public ChatStompController(
            MessageService messageService,
            PresenceService presenceService,
            UserRepository userRepository
    ) {
        this.messageService = messageService;
        this.presenceService = presenceService;
        this.userRepository = userRepository;
    }

    @MessageMapping("/chat/{groupId}")
    public void handleChatMessage(
            @DestinationVariable Long groupId,
            @Payload SendMessageRequest request,
            Principal principal
    ) {
        if (principal == null) return;
        User sender = userRepository.findByEmailIgnoreCase(principal.getName()).orElse(null);
        if (sender == null) return;
        messageService.sendMessage(groupId, request, sender);
    }

    @MessageMapping("/presence.heartbeat")
    public void handleHeartbeat(Principal principal) {
        if (principal != null) {
            presenceService.heartbeat(principal.getName());
        }
    }
}
