import mongoose from "mongoose";

const connectDb = async () => {
    try {
        await mongoose.connect(process.env.MONGODB_URI);
        console.log("Database Connection successful");
    } catch (error) {
        console.log(error.message);
        console.error("Database connection failed");
        process.exit(1);
    }
};

export default connectDb;
