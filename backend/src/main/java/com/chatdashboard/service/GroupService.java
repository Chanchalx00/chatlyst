package com.chatdashboard.service;

import com.chatdashboard.dto.CreateGroupRequest;
import com.chatdashboard.dto.GroupDto;
import com.chatdashboard.dto.MessageDto;
import com.chatdashboard.dto.NotificationDto;
import com.chatdashboard.dto.UserDto;
import com.chatdashboard.entity.*;
import com.chatdashboard.exception.ApiException;
import com.chatdashboard.repository.ChatGroupRepository;
import com.chatdashboard.repository.ChatMessageRepository;
import com.chatdashboard.repository.GroupMemberRepository;
import com.chatdashboard.repository.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;

@Service
public class GroupService {

    private final ChatGroupRepository groupRepository;
    private final GroupMemberRepository memberRepository;
    private final ChatMessageRepository messageRepository;
    private final UserRepository userRepository;
    private final SimpMessagingTemplate messagingTemplate;

    public GroupService(
            ChatGroupRepository groupRepository,
            GroupMemberRepository memberRepository,
            ChatMessageRepository messageRepository,
            UserRepository userRepository,
            SimpMessagingTemplate messagingTemplate
    ) {
        this.groupRepository = groupRepository;
        this.memberRepository = memberRepository;
        this.messageRepository = messageRepository;
        this.userRepository = userRepository;
        this.messagingTemplate = messagingTemplate;
    }

    @Transactional(readOnly = true)
    public List<GroupDto> getGroupsForUser(User user) {
        List<ChatGroup> groups;
        if (user.getRole() == Role.ADMIN) {
            groups = groupRepository.findAll();
        } else {
            groups = memberRepository.findByUserId(user.getId()).stream()
                    .map(GroupMember::getGroup)
                    .toList();
        }

        return groups.stream()
                .map(this::toSummaryDto)
                .sorted(Comparator.comparing(GroupDto::getCreatedAt).reversed())
                .toList();
    }

    @Transactional(readOnly = true)
    public List<GroupDto> getAllGroups() {
        return groupRepository.findAll().stream()
                .map(this::toSummaryDto)
                .sorted(Comparator.comparing(GroupDto::getCreatedAt).reversed())
                .toList();
    }

    @Transactional(readOnly = true)
    public GroupDto getGroupDetail(Long groupId, User requester) {
        ChatGroup group = requireGroup(groupId);
        ensureCanAccess(group, requester);
        return toDetailDto(group);
    }

    @Transactional
    public GroupDto createGroup(CreateGroupRequest req, User creator) {
        ChatGroup group = new ChatGroup(
                req.getName().trim(),
                req.getDescription() != null ? req.getDescription().trim() : "",
                creator
        );
        ChatGroup saved = groupRepository.save(group);

        memberRepository.save(new GroupMember(saved, creator, true));

        if (req.getMemberIds() != null) {
            Set<Long> uniqueIds = new HashSet<>(req.getMemberIds());
            uniqueIds.remove(creator.getId());
            for (Long memberId : uniqueIds) {
                userRepository.findById(memberId).ifPresent(u -> {
                    if (!memberRepository.existsByGroupIdAndUserId(saved.getId(), u.getId())) {
                        memberRepository.save(new GroupMember(saved, u, false));
                        notifyGroupAdded(saved, u, creator);
                    }
                });
            }
        }

        return toDetailDto(saved);
    }

    @Transactional
    public GroupDto addMember(Long groupId, Long userId, User requester) {
        ChatGroup group = requireGroup(groupId);
        ensureCanManage(group, requester);

        User target = userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found."));

        if (!memberRepository.existsByGroupIdAndUserId(groupId, target.getId())) {
            memberRepository.save(new GroupMember(group, target, false));
            if (!target.getId().equals(requester.getId())) {
                notifyGroupAdded(group, target, requester);
            }
        }

        return toDetailDto(group);
    }

    @Transactional
    public GroupDto removeMember(Long groupId, Long userId, User requester) {
        ChatGroup group = requireGroup(groupId);
        boolean removingSelf = requester.getId().equals(userId);
        if (!removingSelf) {
            ensureCanManage(group, requester);
        }

        GroupMember member = memberRepository.findByGroupIdAndUserId(groupId, userId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User is not a member of this group."));

        memberRepository.delete(member);
        return toDetailDto(group);
    }

    @Transactional
    public void deleteGroup(Long groupId, User requester) {
        ChatGroup group = requireGroup(groupId);
        ensureCanManage(group, requester);
        messageRepository.deleteByGroupId(groupId);
        memberRepository.deleteByGroupId(groupId);
        groupRepository.delete(group);
    }

    public ChatGroup requireGroup(Long groupId) {
        return groupRepository.findById(groupId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Group not found."));
    }

    public void ensureCanAccess(ChatGroup group, User user) {
        if (user.getRole() == Role.ADMIN) return;
        if (!memberRepository.existsByGroupIdAndUserId(group.getId(), user.getId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "You are not a member of this group.");
        }
    }

    public void ensureCanManage(ChatGroup group, User user) {
        if (user.getRole() == Role.ADMIN) return;
        if (group.getCreatedBy().getId().equals(user.getId())) return;
        boolean isGroupAdmin = memberRepository.findByGroupIdAndUserId(group.getId(), user.getId())
                .map(GroupMember::isGroupAdmin)
                .orElse(false);
        if (!isGroupAdmin) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Only a group admin or system ADMIN can manage this group.");
        }
    }

    private void notifyGroupAdded(ChatGroup group, User recipient, User actor) {
        NotificationDto notification = new NotificationDto(
                "grp-" + group.getId() + "-" + recipient.getId() + "-" + System.currentTimeMillis(),
                "GROUP_ADDED",
                group.getId(),
                group.getName(),
                actor.getId(),
                actor.getName(),
                actor.getName() + " added you to " + group.getName(),
                Instant.now()
        );
        messagingTemplate.convertAndSend(
                "/topic/users/" + recipient.getId() + "/notifications",
                (Object) notification
        );
    }

    private GroupDto toSummaryDto(ChatGroup g) {
        GroupDto dto = new GroupDto();
        dto.setId(g.getId());
        dto.setName(g.getName());
        dto.setDescription(g.getDescription());
        dto.setCreatedBy(UserDto.from(g.getCreatedBy()));
        dto.setCreatedAt(g.getCreatedAt());
        List<GroupMember> memberEntities = memberRepository.findByGroupId(g.getId());
        dto.setMemberCount(memberEntities.size());
        dto.setMessageCount(messageRepository.countByGroupId(g.getId()));
        ChatMessage last = messageRepository.findTopByGroupIdOrderByCreatedAtDesc(g.getId());
        dto.setLastMessage(last != null ? MessageDto.from(last) : null);
        dto.setMembers(memberEntities.stream()
                .map(m -> new GroupDto.MemberDto(UserDto.from(m.getUser()), m.isGroupAdmin(), m.getJoinedAt()))
                .toList());
        return dto;
    }

    private GroupDto toDetailDto(ChatGroup g) {
        return toSummaryDto(g);
    }
}
