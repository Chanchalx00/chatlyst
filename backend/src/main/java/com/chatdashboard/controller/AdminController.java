package com.chatdashboard.controller;

import com.chatdashboard.dto.GroupDto;
import com.chatdashboard.dto.UserDto;
import com.chatdashboard.entity.Role;
import com.chatdashboard.entity.User;
import com.chatdashboard.exception.ApiException;
import com.chatdashboard.repository.ChatGroupRepository;
import com.chatdashboard.repository.ChatMessageRepository;
import com.chatdashboard.repository.GroupMemberRepository;
import com.chatdashboard.repository.UserRepository;
import com.chatdashboard.service.GroupService;
import com.chatdashboard.service.PresenceService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.Comparator;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('ADMIN')")
public class AdminController {

    private final UserRepository userRepository;
    private final GroupService groupService;
    private final ChatGroupRepository groupRepository;
    private final GroupMemberRepository memberRepository;
    private final ChatMessageRepository messageRepository;
    private final PresenceService presenceService;

    public AdminController(
            UserRepository userRepository,
            GroupService groupService,
            ChatGroupRepository groupRepository,
            GroupMemberRepository memberRepository,
            ChatMessageRepository messageRepository,
            PresenceService presenceService
    ) {
        this.userRepository = userRepository;
        this.groupService = groupService;
        this.groupRepository = groupRepository;
        this.memberRepository = memberRepository;
        this.messageRepository = messageRepository;
        this.presenceService = presenceService;
    }

    @GetMapping("/users")
    public ResponseEntity<List<UserDto>> getAllUsers() {
        List<UserDto> users = userRepository.findAll().stream()
                .map(UserDto::from)
                .sorted(Comparator.comparing(UserDto::getId))
                .toList();
        return ResponseEntity.ok(users);
    }

    @PatchMapping("/users/{id}/role")
    @Transactional
    public ResponseEntity<UserDto> updateUserRole(
            @PathVariable Long id,
            @RequestBody Map<String, String> body,
            @AuthenticationPrincipal UserDetails principal
    ) {
        String rawRole = body.get("role");
        if (rawRole == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "role is required (USER or ADMIN).");
        }

        Role role;
        try {
            role = Role.valueOf(rawRole.trim().toUpperCase());
        } catch (IllegalArgumentException ex) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid role. Use USER or ADMIN.");
        }

        User target = userRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found."));

        if (target.getEmail().equalsIgnoreCase(principal.getUsername()) && role != Role.ADMIN) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "You cannot remove your own ADMIN role.");
        }

        target.setRole(role);
        return ResponseEntity.ok(UserDto.from(userRepository.save(target)));
    }

    @DeleteMapping("/users/{id}")
    @Transactional
    public ResponseEntity<Map<String, String>> deleteUser(
            @PathVariable Long id,
            @AuthenticationPrincipal UserDetails principal
    ) {
        User target = userRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found."));

        if (target.getEmail().equalsIgnoreCase(principal.getUsername())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "You cannot delete your own account.");
        }

        presenceService.removeUserTracking(target.getId());
        messageRepository.deleteBySenderId(target.getId());
        memberRepository.deleteByUserId(target.getId());

        // Delete any groups owned by the deleted user
        groupRepository.findAll().stream()
                .filter(g -> g.getCreatedBy().getId().equals(target.getId()))
                .toList()
                .forEach(g -> {
                    messageRepository.deleteByGroupId(g.getId());
                    memberRepository.deleteByGroupId(g.getId());
                    groupRepository.delete(g);
                });

        userRepository.delete(target);
        return ResponseEntity.ok(Map.of("message", "User deleted."));
    }

    @GetMapping("/groups")
    public ResponseEntity<List<GroupDto>> getAllGroups() {
        return ResponseEntity.ok(groupService.getAllGroups());
    }

    @DeleteMapping("/groups/{groupId}")
    public ResponseEntity<Map<String, String>> deleteGroup(
            @PathVariable Long groupId,
            @AuthenticationPrincipal UserDetails principal
    ) {
        User admin = userRepository.findByEmailIgnoreCase(principal.getUsername())
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Admin not found."));
        groupService.deleteGroup(groupId, admin);
        return ResponseEntity.ok(Map.of("message", "Group deleted."));
    }
}
