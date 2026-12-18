import NextAuth from "next-auth"
import Credentials from "next-auth/providers/credentials"
import connectDb from "./lib/db"
import User from "./models/user.model"
import bcrypt from "bcrypt"
import Google from "next-auth/providers/google"

export const { handlers, signIn, signOut, auth } = NextAuth({
    providers: [
        Credentials({
            credentials: {
                email: {
                    type: "email",
                    label: "Email",
                    placeholder: "johndoe@gmail.com",
                },
                password: {
                    type: "password",
                    label: "Password",
                    placeholder: "*****",
                },
            },
            async authorize(credentials, request) {
                if (
                    typeof credentials?.email !== "string" ||
                    typeof credentials?.password !== "string" ||
                    !credentials.email ||
                    !credentials.password
                ) {
                    throw Error("Missing Credentials")
                }
                const email = credentials.email;
                const password = credentials.password;

                await connectDb();

                const user = await User.findOne({ email }).select("+password")
                if (!user || !user.password) {
                    throw Error("Invalid credentials")
                }
                if (!user.isEmailVerified) {
                    throw Error("Please verify your email first")
                }
                const isMatch = await bcrypt.compare(password, user.password)
                if (!isMatch) {
                    throw Error("Invalid credentials");
                }
                return {
                    id: user._id,
                    name: user.name,
                    email: user.email,
                    role: user.role
                }
            },
        }),
        Google({
            clientId: process.env.AUTH_GOOGLE_ID,
            clientSecret: process.env.AUTH_GOOGLE_SECRET
        })
    ],
    callbacks: {
        async signIn({ user, account }) {
            if (account?.provider == "google") {
                await connectDb()
                let dbUser = await User.findOne({ email: user.email })

                if (!dbUser) {
                    dbUser = await User.create({
                        name: user.name,
                        email: user.email
                    })
                }

                user.id = dbUser._id.toString()
                user.role = dbUser.role
            }
            return true
        },
        async jwt({ token, user, trigger }) {
            // eslint-disable-next-line @typescript-eslint/no-unused-expressions

            if (user) {
                token.name = user.name,
                    token.id = user.id,
                    token.email = user.email,
                    token.role = user.role
                token.roleSyncedAt = Date.now();
            }

            const SYNC_INTERVAL_MS = 5 * 60 * 1000;
            const shouldSync = trigger === "update" || !token.role || !token.roleSyncedAt || Date.now() - (token.roleSyncedAt as number) > SYNC_INTERVAL_MS;

            // DB se hamesha fresh role sync kareing (Google login aur role updates dono ke liye zaroori) 
            if (typeof token.email === "string" && token.email && shouldSync) {
                await connectDb();
                const dbUser = await User.findOne({ email: token.email })
                    .select("_id role")
                    .lean<{ _id: any; role: string } | null>();

                if (dbUser) {
                    token.role = dbUser.role;
                    token.id = dbUser._id.toString();
                    token.roleSyncedAt = Date.now();
                }
            }

            return token
        },
        async session({ token, session }) {

            if (session.user) {
                session.user.name = token.name as string,
                    session.user.id = token.id as string,
                    session.user.email = token.email as string,
                    session.user.role = token.role as string
            }
            return session;
        }
    },
    pages: {
        signIn: "/signin",
        error: "/signin"
    },
    session: {
        strategy: "jwt",
        maxAge: 10 * 24 * 60 * 60
    },
    secret: process.env.AUTH_SECRET,
    trustHost: true,
})
