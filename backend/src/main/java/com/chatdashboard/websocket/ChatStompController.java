package com.chatdashboard.websocket;

import com.chatdashboard.dto.SendMessageRequest;
import com.chatdashboard.entity.Role;
import com.chatdashboard.entity.User;
import com.chatdashboard.repository.GroupMemberRepository;
import com.chatdashboard.repository.UserRepository;
import com.chatdashboard.service.MessageService;
import com.chatdashboard.service.PresenceService;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Controller;

import java.security.Principal;
import java.util.LinkedHashMap;
import java.util.Map;

@Controller
public class ChatStompController {

    private final MessageService messageService;
    private final PresenceService presenceService;
    private final UserRepository userRepository;
    private final GroupMemberRepository groupMemberRepository;
    private final SimpMessagingTemplate messagingTemplate;

    public ChatStompController(
            MessageService messageService,
            PresenceService presenceService,
            UserRepository userRepository,
            GroupMemberRepository groupMemberRepository,
            SimpMessagingTemplate messagingTemplate
    ) {
        this.messageService = messageService;
        this.presenceService = presenceService;
        this.userRepository = userRepository;
        this.groupMemberRepository = groupMemberRepository;
        this.messagingTemplate = messagingTemplate;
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

    @MessageMapping("/chat/{groupId}/typing")
    public void handleTyping(
            @DestinationVariable Long groupId,
            @Payload(required = false) Map<String, Object> payload,
            Principal principal
    ) {
        if (principal == null) return;
        User sender = userRepository.findByEmailIgnoreCase(principal.getName()).orElse(null);
        if (sender == null) return;
        if (sender.getRole() != Role.ADMIN && !groupMemberRepository.existsByGroupIdAndUserId(groupId, sender.getId())) {
            return;
        }

        boolean typing = payload != null && Boolean.TRUE.equals(payload.get("typing"));
        Map<String, Object> event = new LinkedHashMap<>();
        event.put("groupId", groupId);
        event.put("userId", sender.getId());
        event.put("name", sender.getName());
        event.put("typing", typing);

        messagingTemplate.convertAndSend("/topic/groups/" + groupId + "/typing", event);
    }

    @MessageMapping("/presence.heartbeat")
    public void handleHeartbeat(Principal principal) {
        if (principal != null) {
            presenceService.heartbeat(principal.getName());
        }
    }
}
