package danang_coffee_api.service;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class OrderCancellationNoteTest {
    @Test
    void keepsTheReasonWhenTheOriginalNoteAlreadyFillsTheColumn() {
        String reason = OrderCancellationNote.requireReason("  Hết nguyên liệu  ");
        String note = OrderCancellationNote.withReason("a".repeat(255), reason);

        assertThat(note).hasSize(255);
        assertThat(OrderCancellationNote.reasonFrom(note)).isEqualTo("Hết nguyên liệu");
        assertThat(OrderCancellationNote.reasonFrom(OrderCancellationNote.withoutReason(note))).isNull();
    }

    @Test
    void rejectsBlankReasonsAndKeepsExistingBaristaNotesReadable() {
        assertThatThrownBy(() -> OrderCancellationNote.requireReason("   "))
                .isInstanceOf(IllegalArgumentException.class);
        assertThat(OrderCancellationNote.reasonFrom("Ít đá | [HỦY]: Hết sữa")).isEqualTo("Hết sữa");
    }
}
