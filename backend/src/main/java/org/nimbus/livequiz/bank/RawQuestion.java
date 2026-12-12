package org.nimbus.livequiz.bank;

import java.util.List;

/** A question as read from a file, before validation. */
public record RawQuestion(String id, String text, List<String> options, String correctAnswer, String source) {}
