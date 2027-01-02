package com.chatdashboard.service;

import com.chatdashboard.dto.MessageDto;
import com.chatdashboard.dto.NotificationDto;
import com.chatdashboard.dto.SendMessageRequest;
import com.chatdashboard.entity.ChatGroup;
import com.chatdashboard.entity.ChatMessage;
import com.chatdashboard.entity.GroupMember;
import com.chatdashboard.entity.MessageType;
import com.chatdashboard.entity.User;
import com.chatdashboard.exception.ApiException;
import com.chatdashboard.repository.ChatMessageRepository;
import com.chatdashboard.repository.GroupMemberRepository;
import com.chatdashboard.repository.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;

@Service
public class MessageService {

    private final ChatMessageRepository messageRepository;
    private final GroupMemberRepository groupMemberRepository;
    private final GroupService groupService;
    private final UserRepository userRepository;
    private final SimpMessagingTemplate messagingTemplate;

    public MessageService(
            ChatMessageRepository messageRepository,
            GroupMemberRepository groupMemberRepository,
            GroupService groupService,
            UserRepository userRepository,
            SimpMessagingTemplate messagingTemplate
    ) {
        this.messageRepository = messageRepository;
        this.groupMemberRepository = groupMemberRepository;
        this.groupService = groupService;
        this.userRepository = userRepository;
        this.messagingTemplate = messagingTemplate;
    }

    @Transactional(readOnly = true)
    public List<MessageDto> getMessages(Long groupId, User requester) {
        ChatGroup group = groupService.requireGroup(groupId);
        groupService.ensureCanAccess(group, requester);
        return messageRepository.findByGroupIdOrderByCreatedAtAsc(groupId).stream()
                .map(MessageDto::from)
                .toList();
    }

    @Transactional
    public MessageDto sendMessage(Long groupId, SendMessageRequest req, User sender) {
        ChatGroup group = groupService.requireGroup(groupId);
        groupService.ensureCanAccess(group, sender);

        String content = req.getContent() != null ? req.getContent().trim() : "";
        boolean hasMedia = req.getMediaUrl() != null && !req.getMediaUrl().isBlank();

        if (content.isEmpty() && !hasMedia) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Message content or media file is required.");
        }

        ChatMessage msg = new ChatMessage();
        msg.setGroup(group);
        msg.setSender(sender);
        msg.setContent(content);
        msg.setType(req.getType() != null ? req.getType() : (hasMedia ? MessageType.FILE : MessageType.TEXT));
        if (hasMedia) {
            msg.setMediaUrl(req.getMediaUrl().trim());
            msg.setMediaName(req.getMediaName());
            msg.setMediaContentType(req.getMediaContentType());
            msg.setMediaSize(req.getMediaSize());
        }
        msg.setCreatedAt(Instant.now());

        ChatMessage saved = messageRepository.save(msg);

        sender.setLastActiveAt(Instant.now());
        userRepository.save(sender);

        MessageDto dto = MessageDto.from(saved);
        messagingTemplate.convertAndSend("/topic/groups/" + groupId, (Object) dto);

        // Push private notification to every other group member
        String preview = !content.isEmpty()
                ? (content.length() > 90 ? content.substring(0, 90) + "…" : content)
                : ("Shared " + (msg.getMediaName() != null ? msg.getMediaName() : msg.getType().name().toLowerCase()));

        List<GroupMember> members = groupMemberRepository.findByGroupId(groupId);
        for (GroupMember m : members) {
            Long recipientId = m.getUser().getId();
            if (recipientId.equals(sender.getId())) continue;
            NotificationDto notification = new NotificationDto(
                    "msg-" + saved.getId() + "-" + recipientId,
                    "MESSAGE",
                    groupId,
                    group.getName(),
                    sender.getId(),
                    sender.getName(),
                    preview,
                    saved.getCreatedAt()
            );
            messagingTemplate.convertAndSend("/topic/users/" + recipientId + "/notifications", (Object) notification);
        }

        return dto;
    }
}
