import mongoose from 'mongoose';
import dotenv from 'dotenv';
import StartupApplication from './models/StartupApplication.js';

import path from 'path';
dotenv.config({ path: './backend/.env' });

const check = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected to MongoDB!');
    
    const count = await StartupApplication.countDocuments();
    console.log(`Total applications in database: ${count}`);
    
    const apps = await StartupApplication.find().select('applicationId status published publishedCategory publicProfile');
    console.log('Applications details:');
    console.log(JSON.stringify(apps, null, 2));
    
    process.exit(0);
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  }
};

check();
