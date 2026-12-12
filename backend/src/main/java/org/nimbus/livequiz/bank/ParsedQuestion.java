package org.nimbus.livequiz.bank;

import java.util.List;

public record ParsedQuestion(String externalId, String text, List<String> options, int correctIndex) {}
