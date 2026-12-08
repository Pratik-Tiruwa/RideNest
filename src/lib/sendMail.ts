import nodemailer from "nodemailer"

const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
        user: process.env.EMAIL,
        pass: process.env.PASS
    }
})

export const sendMail = async (to: string, subject: string, html: string) => {
    await transporter.sendMail({
        from: `"RideNest" <${process.env.EMAIL}>`,
        to,
        subject,
        text:
            html.replace(/<[^>]+>/g, " ").replace(/\s=/g, " ").trim(),
        html,
    })
}

