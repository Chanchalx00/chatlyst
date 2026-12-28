package com.chatdashboard.service;

import com.chatdashboard.entity.MessageType;
import com.chatdashboard.exception.ApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.net.MalformedURLException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.*;

@Service
public class FileStorageService {

    private static final Set<String> ALLOWED_EXTENSIONS = Set.of(
            "jpg", "jpeg", "png", "gif", "webp", "bmp",
            "mp4", "webm", "mov", "mkv", "avi",
            "mp3", "wav", "ogg", "m4a", "flac",
            "pdf", "txt", "csv", "json", "md",
            "doc", "docx", "xls", "xlsx", "ppt", "pptx", "zip"
    );

    private static final Set<String> IMAGE_EXTENSIONS = Set.of("jpg", "jpeg", "png", "gif", "webp", "bmp");
    private static final Set<String> VIDEO_EXTENSIONS = Set.of("mp4", "webm", "mov", "mkv", "avi");
    private static final Set<String> AUDIO_EXTENSIONS = Set.of("mp3", "wav", "ogg", "m4a", "flac");

    private final Path uploadRoot;

    public FileStorageService(@Value("${app.upload.dir:uploads}") String uploadDir) {
        this.uploadRoot = Paths.get(uploadDir).toAbsolutePath().normalize();
        try {
            Files.createDirectories(this.uploadRoot);
        } catch (IOException ex) {
            throw new IllegalStateException("Could not create upload directory: " + this.uploadRoot, ex);
        }
    }

    public Map<String, Object> store(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Please select a non-empty file to upload.");
        }

        String originalName = Optional.ofNullable(file.getOriginalFilename()).orElse("file");
        // Strip any client-supplied directory components
        originalName = Paths.get(originalName).getFileName().toString().replaceAll("[^a-zA-Z0-9._\\- ]", "_");
        String ext = extractExtension(originalName);

        if (ext.isEmpty() || !ALLOWED_EXTENSIONS.contains(ext)) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    "Unsupported file type (." + ext + "). Allowed: images, videos, audio, PDF, Office docs, TXT/CSV/JSON/ZIP."
            );
        }

        String storedName = UUID.randomUUID() + "." + ext;
        Path target = this.uploadRoot.resolve(storedName).normalize();
        if (!target.startsWith(this.uploadRoot)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid file path.");
        }

        try (InputStream in = file.getInputStream()) {
            Files.copy(in, target, StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException ex) {
            throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "Failed to store uploaded file.");
        }

        String contentType = Optional.ofNullable(file.getContentType()).orElse("application/octet-stream");
        MessageType messageType = detectMessageType(ext);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("storedName", storedName);
        result.put("url", "/api/files/" + storedName);
        result.put("fileName", originalName);
        result.put("contentType", contentType);
        result.put("size", file.getSize());
        result.put("messageType", messageType.name());
        return result;
    }

    public Resource loadAsResource(String storedName) {
        if (storedName == null || storedName.contains("..") || storedName.contains("/") || storedName.contains("\\")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid file name.");
        }

        Path path = this.uploadRoot.resolve(storedName).normalize();
        if (!path.startsWith(this.uploadRoot) || !Files.exists(path)) {
            throw new ApiException(HttpStatus.NOT_FOUND, "File not found.");
        }

        try {
            return new UrlResource(path.toUri());
        } catch (MalformedURLException ex) {
            throw new ApiException(HttpStatus.NOT_FOUND, "File not found.");
        }
    }

    public String detectContentType(String storedName) {
        try {
            Path path = this.uploadRoot.resolve(storedName).normalize();
            String probed = Files.probeContentType(path);
            if (probed != null) return probed;
        } catch (IOException ignored) {}

        String ext = extractExtension(storedName);
        return switch (ext) {
            case "jpg", "jpeg" -> "image/jpeg";
            case "png" -> "image/png";
            case "gif" -> "image/gif";
            case "webp" -> "image/webp";
            case "bmp" -> "image/bmp";
            case "mp4" -> "video/mp4";
            case "webm" -> "video/webm";
            case "mov" -> "video/quicktime";
            case "mp3" -> "audio/mpeg";
            case "wav" -> "audio/wav";
            case "ogg" -> "audio/ogg";
            case "pdf" -> "application/pdf";
            case "txt", "csv", "md" -> "text/plain; charset=utf-8";
            case "json" -> "application/json";
            default -> "application/octet-stream";
        };
    }

    public boolean isInlineSafe(String contentType) {
        if (contentType == null) return false;
        String ct = contentType.toLowerCase(Locale.ROOT);
        return ct.startsWith("image/")
                || ct.startsWith("video/")
                || ct.startsWith("audio/")
                || ct.equals("application/pdf")
                || ct.startsWith("text/plain");
    }

    private String extractExtension(String filename) {
        int idx = filename.lastIndexOf('.');
        if (idx < 0 || idx == filename.length() - 1) return "";
        return filename.substring(idx + 1).toLowerCase(Locale.ROOT);
    }

    private MessageType detectMessageType(String ext) {
        if (IMAGE_EXTENSIONS.contains(ext)) return MessageType.IMAGE;
        if (VIDEO_EXTENSIONS.contains(ext)) return MessageType.VIDEO;
        if (AUDIO_EXTENSIONS.contains(ext)) return MessageType.AUDIO;
        return MessageType.FILE;
    }
}
