package com.chatdashboard.controller;

import com.chatdashboard.dto.CreateGroupRequest;
import com.chatdashboard.dto.GroupDto;
import com.chatdashboard.dto.MessageDto;
import com.chatdashboard.dto.SendMessageRequest;
import com.chatdashboard.entity.User;
import com.chatdashboard.exception.ApiException;
import com.chatdashboard.repository.UserRepository;
import com.chatdashboard.service.GroupService;
import com.chatdashboard.service.MessageService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/groups")
public class GroupController {

    private final GroupService groupService;
    private final MessageService messageService;
    private final UserRepository userRepository;

    public GroupController(GroupService groupService, MessageService messageService, UserRepository userRepository) {
        this.groupService = groupService;
        this.messageService = messageService;
        this.userRepository = userRepository;
    }

    @GetMapping
    public ResponseEntity<List<GroupDto>> listMyGroups(@AuthenticationPrincipal UserDetails principal) {
        return ResponseEntity.ok(groupService.getGroupsForUser(currentUser(principal)));
    }

    @PostMapping
    public ResponseEntity<GroupDto> createGroup(
            @Valid @RequestBody CreateGroupRequest request,
            @AuthenticationPrincipal UserDetails principal
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(groupService.createGroup(request, currentUser(principal)));
    }

    @GetMapping("/{groupId}")
    public ResponseEntity<GroupDto> getGroup(
            @PathVariable Long groupId,
            @AuthenticationPrincipal UserDetails principal
    ) {
        return ResponseEntity.ok(groupService.getGroupDetail(groupId, currentUser(principal)));
    }

    @PostMapping("/{groupId}/members")
    public ResponseEntity<GroupDto> addMember(
            @PathVariable Long groupId,
            @RequestBody Map<String, Long> body,
            @AuthenticationPrincipal UserDetails principal
    ) {
        Long userId = body.get("userId");
        if (userId == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "userId is required.");
        }
        return ResponseEntity.ok(groupService.addMember(groupId, userId, currentUser(principal)));
    }

    @DeleteMapping("/{groupId}/members/{userId}")
    public ResponseEntity<GroupDto> removeMember(
            @PathVariable Long groupId,
            @PathVariable Long userId,
            @AuthenticationPrincipal UserDetails principal
    ) {
        return ResponseEntity.ok(groupService.removeMember(groupId, userId, currentUser(principal)));
    }

    @DeleteMapping("/{groupId}")
    public ResponseEntity<Map<String, String>> deleteGroup(
            @PathVariable Long groupId,
            @AuthenticationPrincipal UserDetails principal
    ) {
        groupService.deleteGroup(groupId, currentUser(principal));
        return ResponseEntity.ok(Map.of("message", "Group deleted."));
    }

    @GetMapping("/{groupId}/messages")
    public ResponseEntity<List<MessageDto>> getMessages(
            @PathVariable Long groupId,
            @AuthenticationPrincipal UserDetails principal
    ) {
        return ResponseEntity.ok(messageService.getMessages(groupId, currentUser(principal)));
    }

    @PostMapping("/{groupId}/messages")
    public ResponseEntity<MessageDto> sendMessage(
            @PathVariable Long groupId,
            @RequestBody SendMessageRequest request,
            @AuthenticationPrincipal UserDetails principal
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(messageService.sendMessage(groupId, request, currentUser(principal)));
    }

    private User currentUser(UserDetails principal) {
        return userRepository.findByEmailIgnoreCase(principal.getUsername())
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "User not found."));
    }
}
