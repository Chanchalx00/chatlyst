package com.chatdashboard.dto;

import java.time.Instant;
import java.util.List;

public class GroupDto {
    private Long id;
    private String name;
    private String description;
    private UserDto createdBy;
    private Instant createdAt;
    private long memberCount;
    private long messageCount;
    private MessageDto lastMessage;
    private List<MemberDto> members;

    public static class MemberDto {
        private UserDto user;
        private boolean groupAdmin;
        private Instant joinedAt;

        public MemberDto(UserDto user, boolean groupAdmin, Instant joinedAt) {
            this.user = user;
            this.groupAdmin = groupAdmin;
            this.joinedAt = joinedAt;
        }

        public UserDto getUser() { return user; }
        public boolean isGroupAdmin() { return groupAdmin; }
        public Instant getJoinedAt() { return joinedAt; }
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }

    public UserDto getCreatedBy() { return createdBy; }
    public void setCreatedBy(UserDto createdBy) { this.createdBy = createdBy; }

    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }

    public long getMemberCount() { return memberCount; }
    public void setMemberCount(long memberCount) { this.memberCount = memberCount; }

    public long getMessageCount() { return messageCount; }
    public void setMessageCount(long messageCount) { this.messageCount = messageCount; }

    public MessageDto getLastMessage() { return lastMessage; }
    public void setLastMessage(MessageDto lastMessage) { this.lastMessage = lastMessage; }

    public List<MemberDto> getMembers() { return members; }
    public void setMembers(List<MemberDto> members) { this.members = members; }
}
