import { register } from 'node:module';

register(
  'data:text/javascript,' +
    encodeURIComponent(
      'export async function resolve(specifier, context, nextResolve) { try { return await nextResolve(specifier, context); } catch (err) { if (specifier.startsWith(".")) return nextResolve(specifier + ".ts", context); throw err; } }'
    )
);
