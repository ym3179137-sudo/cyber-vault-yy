self.__uv$config = {
    // ... other settings ...

    // Add these lines:
    bare: 'https://bare.mercuryworkshop.com/',
    encodeUrl: true,
    // This often helps with complex sites like Discord
    websocket: true,
    // This can help with sites that have strict security policies
    block: [
        'https://www.google.com/recaptcha/api.js', // Example, might need adjusting
    ]
};