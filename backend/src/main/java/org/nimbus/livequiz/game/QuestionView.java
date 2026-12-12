package org.nimbus.livequiz.game;

import java.util.List;

/** What players see. Deliberately has NO correct-answer field. */
public record QuestionView(long id, int position, int total, String text, List<String> options) {}
