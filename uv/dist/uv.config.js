self.__uv$config = {
	prefix: '/service/',
	bare: 'https://bare.arch.is/',
	encodeUrl: Ultraviolet.codec.xor.encode,
	decodeUrl: Ultraviolet.codec.xor.decode,
	handler: '/uv/dist/uv.handler.js',
	bundle: '/uv/dist/uv.bundle.js',
	config: '/uv/dist/uv.config.js',
	sw: '/uv/dist/uv.sw.js', // <--- Now points to the dist folder!
};