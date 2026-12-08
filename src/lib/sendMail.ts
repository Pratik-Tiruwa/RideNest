import nodemailer from "nodemailer"

const useBrevo = Boolean(process.env.BREVO_SMPT_USER && process.env.BREVO_SMTP_PASS)

const transporter = useBrevo ? nodemailer.createTransport({
    host: "smtp-relay.brevo.com",
    port: 587,
    secure: false,
    auth: {
        user: process.env.BREVO_SMTP_USER,
        pass: process.env.BREVO_SMTP_PASS,
    },
})
    : nodemailer.createTransport({
        service: "gmail",
        auth: {
            user: process.env.EMAIL,
            pass: process.env.PASS
        }
    })

export const sendMail = async (to: string, subject: string, html: string) => {

    const senderEmail = useBrevo ? process.env.BREVO_FROM_EMAIL || process.env.EMAIL : process.env.EMAIL

    await transporter.sendMail({
        from: `"RideNest" <${senderEmail}>`,
        to,
        subject,
        text:
            html.replace(/<[^>]+>/g, " ").replace(/\s=/g, " ").trim(),
        html,
    })
}

