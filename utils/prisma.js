/*
sempre importante lembrar de rodar a migration do banco com o comando

npm run prisma:migrate

*/

// Importa o cliente gerado a partir de prisma/schema.prisma.
import { PrismaClient } from "@prisma/client";

// Cria uma única instância por processo; os módulos ESM também reutilizam este arquivo.
const prisma = new PrismaClient();

// Exporta o cliente para que rotas e serviços usem os modelos do schema Prisma.
export default prisma;

/**
 * Exemplo de consulta:
 * const filmes = await prisma.movie.findMany({
 *   include: { genres: { include: { genre: true } } },
 * });
 */
