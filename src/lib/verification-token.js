const tokenPattern = /^[A-Za-z0-9_-]{32,128}$/;
export function isVerificationToken(value) {
    return tokenPattern.test(value);
}
