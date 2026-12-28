package com.chatdashboard.dto;

import com.chatdashboard.entity.ChatMessage;
import com.chatdashboard.entity.MessageType;
import java.time.Instant;

public class MessageDto {
    private Long id;
    private Long groupId;
    private UserDto sender;
    private String content;
    private MessageType type;
    private String mediaUrl;
    private String mediaName;
    private String mediaContentType;
    private Long mediaSize;
    private Instant createdAt;

    public static MessageDto from(ChatMessage m) {
        MessageDto dto = new MessageDto();
        dto.id = m.getId();
        dto.groupId = m.getGroup().getId();
        dto.sender = UserDto.from(m.getSender());
        dto.content = m.getContent();
        dto.type = m.getType();
        dto.mediaUrl = m.getMediaUrl();
        dto.mediaName = m.getMediaName();
        dto.mediaContentType = m.getMediaContentType();
        dto.mediaSize = m.getMediaSize();
        dto.createdAt = m.getCreatedAt();
        return dto;
    }

    public Long getId() { return id; }
    public Long getGroupId() { return groupId; }
    public UserDto getSender() { return sender; }
    public String getContent() { return content; }
    public MessageType getType() { return type; }
    public String getMediaUrl() { return mediaUrl; }
    public String getMediaName() { return mediaName; }
    public String getMediaContentType() { return mediaContentType; }
    public Long getMediaSize() { return mediaSize; }
    public Instant getCreatedAt() { return createdAt; }
}
