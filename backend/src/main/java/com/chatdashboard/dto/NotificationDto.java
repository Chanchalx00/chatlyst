package com.chatdashboard.dto;

import java.time.Instant;

public record NotificationDto(
        String id,
        String type,
        Long groupId,
        String groupName,
        Long senderId,
        String senderName,
        String preview,
        Instant createdAt
) {}
