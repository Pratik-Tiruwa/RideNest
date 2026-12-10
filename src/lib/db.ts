import mongoose from 'mongoose';

const mongodbUrl = process.env.MONGODB_URL

if (!mongodbUrl) {
    throw new Error("db url not found")
}

let cached = global.mongooseConnection
if (!cached) {
    cached = global.mongooseConnection = { connection: null, promise: null }
}

const connectDb = async () => {
    if (cached.connection) {
        // console.log("Cached connection return")
        return cached.connection
    } 

    // if(cached.promise) { 
    //     console.log("Promise Connection")
    // }

    if (!cached.promise) {
        //  console.log("New Connection")
        cached.promise = mongoose.connect(mongodbUrl).then(c => c.connection)
    }

    try {
        cached.connection = await cached.promise
        return cached.connection;
    } catch (error) {
        cached.promise = null;
        console.log(error)
        throw error;
    }
}

export default connectDb;