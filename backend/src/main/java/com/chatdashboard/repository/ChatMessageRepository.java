package com.chatdashboard.repository;

import com.chatdashboard.entity.ChatMessage;
import com.chatdashboard.entity.MessageType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;

public interface ChatMessageRepository extends JpaRepository<ChatMessage, Long> {
    List<ChatMessage> findByGroupIdOrderByCreatedAtAsc(Long groupId);
    long countByGroupId(Long groupId);
    long countByTypeNot(MessageType type);
    ChatMessage findTopByGroupIdOrderByCreatedAtDesc(Long groupId);

    @Modifying
    @Transactional
    void deleteByGroupId(Long groupId);

    @Modifying
    @Transactional
    void deleteBySenderId(Long senderId);
}
