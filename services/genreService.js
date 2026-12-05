import prisma from "../utils/prisma.js";
import { error, requireId } from "./domainSupport.js";

export async function list() {
  return prisma.genre.findMany({ take: 100, orderBy: { name: "asc" } });
}
export async function get(id) {
  return prisma.genre.findUniqueOrThrow({ where: { id: requireId(id) } });
}
export async function create({ name }) {
  if (typeof name !== "string" || !name.trim() || name.length > 60)
    throw error("Nome de gênero inválido.");
  return prisma.genre.create({ data: { name: name.trim() } });
}
export async function update(id, { name }) {
  const genreId = requireId(id);
  if (typeof name !== "string" || !name.trim() || name.length > 60)
    throw error("Nome de gênero inválido.");
  return prisma.genre.update({
    where: { id: genreId },
    data: { name: name.trim() },
  });
}
export async function remove(id) {
  return prisma.genre.delete({ where: { id: requireId(id) } });
}
