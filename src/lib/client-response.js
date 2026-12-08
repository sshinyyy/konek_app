export async function readJsonResponse(response, fallback) {
    const body = await response.text();
    try {
        return JSON.parse(body);
    }
    catch (error) {
        if (error instanceof SyntaxError)
            throw new Error(fallback);
        throw error;
    }
}
