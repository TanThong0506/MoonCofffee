package danang_coffee_api.service.public_api;

import danang_coffee_api.config.StoreBrand;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import static org.springframework.http.HttpStatus.BAD_GATEWAY;

@Service
@RequiredArgsConstructor
public class EmailService {

    private final JavaMailSender mailSender;

    public void sendInvoiceEmail(String address, Integer invoiceId, byte[] receipt) {
        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setTo(address);
            helper.setSubject("[" + StoreBrand.NAME + "] Hóa đơn #" + invoiceId);
            helper.setText("Cảm ơn bạn đã ghé " + StoreBrand.NAME + ". Hóa đơn của bạn nằm trong tệp đính kèm.");
            helper.addAttachment("hoa-don-" + invoiceId + ".html", new ByteArrayResource(receipt), "text/html; charset=UTF-8");
            mailSender.send(message);
        } catch (MessagingException | MailException error) {
            throw new ResponseStatusException(BAD_GATEWAY, "Đã lưu email nhưng chưa gửi được hóa đơn. Vui lòng thử gửi lại.", error);
        }
    }

    public void sendOtpEmail(String toEmail, String otpCode, long validityMinutes) {
        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");

            helper.setTo(toEmail);
            helper.setSubject("[" + StoreBrand.NAME + "] Mã xác nhận khôi phục mật khẩu");

            // Template HTML Email siêu đẹp, chuyên nghiệp
            String htmlContent = "<div style='font-family: Arial, sans-serif; max-width: 500px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px; padding: 20px; background-color: #f9f9f9;'>"
                    + "<div style='text-align: center;'>"
                    + "<h2 style='color: #87532e;'>" + StoreBrand.NAME + "</h2>"
                    + "</div>"
                    + "<hr style='border: none; border-top: 1px solid #ddd;'>"
                    + "<p style='font-size: 16px; color: #333;'>Xin chào,</p>"
                    + "<p style='font-size: 15px; color: #555;'>Bạn vừa yêu cầu khôi phục mật khẩu. Dưới đây là mã xác thực (OTP) của bạn. Mã này có hiệu lực trong vòng <strong>"
                    + validityMinutes + " phút</strong>:</p>"
                    + "<div style='text-align: center; margin: 25px 0;'>"
                    + "<span style='font-size: 32px; font-weight: bold; color: #fff; background-color: #d2691e; padding: 10px 20px; border-radius: 5px; letter-spacing: 5px;'>" 
                    + otpCode + "</span>"
                    + "</div>"
                    + "<p style='font-size: 14px; color: #d9534f;'><strong>Lưu ý:</strong> KHÔNG chia sẻ mã này cho bất kỳ ai, kể cả nhân viên quán.</p>"
                    + "<hr style='border: none; border-top: 1px solid #ddd;'>"
                    + "<p style='font-size: 12px; color: #999; text-align: center;'>&copy; 2026 " + StoreBrand.NAME + "</p>"
                    + "</div>";

            helper.setText(htmlContent, true); // true = Bật chế độ HTML
            mailSender.send(message);

        } catch (MessagingException e) {
            throw new RuntimeException("Lỗi khi gửi email: " + e.getMessage());
        }
    }
}
