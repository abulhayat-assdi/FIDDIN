// Uses Playwright's own browser, or another Chromium named in CHROMIUM_PATH.
import { chromium } from 'playwright';
export const launch = () => chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox', '--headless=new', '--disable-gpu', '--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests'] } : {});
