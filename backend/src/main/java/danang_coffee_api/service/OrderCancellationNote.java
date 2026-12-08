package danang_coffee_api.service;

public final class OrderCancellationNote {
    private static final String MARKER = "[HỦY]: ";
    private static final String SEPARATOR = " | ";
    private static final int NOTE_LENGTH = 255;

    private OrderCancellationNote() {}

    public static String requireReason(String reason) {
        if (reason == null || reason.isBlank()) throw new IllegalArgumentException("Vui lòng nhập lý do hủy món.");
        String cleaned = reason.strip();
        if (cleaned.length() > 200 || cleaned.contains(MARKER)) {
            throw new IllegalArgumentException("Lý do hủy món phải hợp lệ và tối đa 200 ký tự.");
        }
        return cleaned;
    }

    public static String withReason(String note, String reason) {
        String suffix = MARKER + reason;
        String existing = withoutReason(note);
        if (existing == null || existing.isBlank()) return suffix;
        int limit = NOTE_LENGTH - suffix.length() - SEPARATOR.length();
        return existing.substring(0, Math.min(existing.length(), limit)).stripTrailing() + SEPARATOR + suffix;
    }

    public static String reasonFrom(String note) {
        if (note == null) return null;
        int position = note.lastIndexOf(MARKER);
        if (position < 0) return null;
        String reason = note.substring(position + MARKER.length()).strip();
        return reason.isBlank() ? null : reason;
    }

    public static String withoutReason(String note) {
        if (note == null) return null;
        int position = note.indexOf(MARKER);
        if (position < 0) return note;
        String prefix = note.substring(0, position);
        return (prefix.endsWith(SEPARATOR) ? prefix.substring(0, prefix.length() - SEPARATOR.length()) : prefix).stripTrailing();
    }
}
