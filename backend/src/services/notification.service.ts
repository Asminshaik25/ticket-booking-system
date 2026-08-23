import QRCode from 'qrcode';

export class NotificationService {
  static async generateQrCode(payload: string): Promise<string> {
    try {
      // Generates a base64 Data URL (PNG format)
      return await QRCode.toDataURL(payload, {
        margin: 2,
        width: 300,
      });
    } catch (error) {
      console.error('[NotificationService]: Failed to generate QR code:', error);
      throw new Error('QR code generation failed.');
    }
  }

  static async sendBookingConfirmationEmail(
    email: string,
    customerName: string,
    bookingDetails: {
      bookingReference: string;
      eventTitle: string;
      eventDate: Date;
      startTime: string;
      venueName: string;
      seats: string[];
      totalAmount: number;
    },
    qrDataUrl: string
  ): Promise<boolean> {
    const formattedDate = new Date(bookingDetails.eventDate).toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

    const emailSubject = `Your SeatFlow ticket — ${bookingDetails.bookingReference}`;
    const emailBody = `
=========================================
SEATFLOW CONFIRMATION
=========================================
Hello ${customerName},

Your booking is confirmed.

Event:             ${bookingDetails.eventTitle}
Date:              ${formattedDate}
Time:              ${bookingDetails.startTime}
Venue:             ${bookingDetails.venueName}
Seats:             ${bookingDetails.seats.join(', ')}
Total Paid:        ₹${bookingDetails.totalAmount.toFixed(2)}
Booking Reference: ${bookingDetails.bookingReference}

Your QR ticket payload: "${bookingDetails.bookingReference}"
(A QR Code image is generated and attached to this ticket record)

Thank you for booking with SeatFlow.
=========================================
    `;

    console.log(`[NotificationService]: Sending email to ${email}`);
    console.log(emailBody);

    // If Resend API Key is provided, we can add real email logic here
    const apiKey = process.env.EMAIL_API_KEY;
    if (apiKey) {
      try {
        // Dynamic import of a simple HTTP client to send the mail via Resend REST API
        // to avoid external dependency package issues
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            from: process.env.EMAIL_FROM || 'SeatFlow <noreply@seatflow.dev>',
            to: email,
            subject: emailSubject,
            html: `<pre>${emailBody}</pre><br/><img src="${qrDataUrl}" alt="QR Ticket"/>`,
          }),
        });

        if (response.ok) {
          console.log('[NotificationService]: Email sent successfully via Resend API.');
          return true;
        } else {
          const errText = await response.text();
          console.error('[NotificationService]: Resend API responded with error:', errText);
          return false;
        }
      } catch (error) {
        console.error('[NotificationService]: Error sending real email via API:', error);
        return false;
      }
    }

    console.log('[NotificationService]: Using Mock Email delivery (printed to server logs).');
    return true; // Mock send succeeds
  }
}
