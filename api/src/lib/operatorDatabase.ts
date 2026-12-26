const localDatabaseUrl =
	"postgresql://davar:local-development-only@127.0.0.1:5432/davar_v2_development";

export function operatorDatabaseUrl(env: {
	DATABASE_URL?: string;
	DATABASE_PUBLIC_URL?: string;
}): string {
	const url = env.DATABASE_URL?.trim();
	const publicUrl = env.DATABASE_PUBLIC_URL?.trim();
	if (!url) return publicUrl || localDatabaseUrl;
	if (publicUrl && new URL(url).hostname.toLowerCase().endsWith(".railway.internal")) {
		return publicUrl;
	}
	return url;
}
