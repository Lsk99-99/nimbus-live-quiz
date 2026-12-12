package org.nimbus.livequiz.web;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public final class Dto {
    private Dto() {}
    public record Login(@NotBlank @Email @Size(max = 255) String email, @NotBlank @Size(max = 200) String password) {}
    public record CreateQuiz(@NotBlank @Size(max = 200) String title, @NotNull @Min(60) @Max(120) Integer timerSeconds) {}
    public record CreateSession(@Min(60) @Max(120) Integer timerSeconds) {}
    public record Join(@NotBlank @Size(max = 12) String code, @NotBlank @Size(max = 60) String name) {}
    public record Answer(@NotNull Long questionId, @NotNull @Min(0) @Max(3) Integer optionIndex) {}
}
