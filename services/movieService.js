import prisma from "../utils/prisma.js";
import { audit, error, requireId } from "./domainSupport.js";

const includes = { genres: { include: { genre: true } } };
export function serializeMovie(movie) {
  const { createdAt: _createdAt, genres, ...fields } = movie;
  return { ...fields, genres: genres.map(({ genre }) => genre.name) };
}

export async function list(filters = {}) {
  const where = {
    active: filters.active ?? true,
    ...(filters.title
      ? { title: { contains: String(filters.title), mode: "insensitive" } }
      : {}),
    ...(filters.ageRating ? { ageRating: filters.ageRating } : {}),
    ...(filters.genreId
      ? { genres: { some: { genreId: requireId(filters.genreId, "Gênero") } } }
      : {}),
  };
  const movies = await prisma.movie.findMany({
    where,
    take: 100,
    include: includes,
    orderBy: { title: "asc" },
  });
  return movies.map(serializeMovie);
}
export async function get(id) {
  const movie = await prisma.movie.findFirstOrThrow({
    where: { id: requireId(id), active: true },
    include: includes,
  });
  return serializeMovie(movie);
}
function validate(data) {
  if (
    data.title !== undefined &&
    (typeof data.title !== "string" ||
      !data.title.trim() ||
      data.title.length > 180)
  )
    throw error("Título inválido.");
  if (
    data.durationMinutes !== undefined &&
    (!Number.isInteger(Number(data.durationMinutes)) ||
      Number(data.durationMinutes) < 1)
  )
    throw error("Duração inválida.");
  if (
    data.ageRating !== undefined &&
    (typeof data.ageRating !== "string" ||
      !data.ageRating.trim() ||
      data.ageRating.length > 10)
  )
    throw error("Classificação indicativa inválida.");
  if (
    data.poster !== undefined &&
    data.poster !== null &&
    (typeof data.poster !== "string" || data.poster.length > 500)
  ) {
    throw error("Poster inválido.");
  }
}
export async function create(payload, actorId) {
  const { genreIds = [], ...data } = payload ?? {};
  if (!Array.isArray(genreIds)) throw error("genreIds deve ser uma lista.");
  const parsedGenreIds = genreIds.map((id) => requireId(id, "Gênero"));
  validate(data);
  if (!data.title || !data.durationMinutes || !data.ageRating)
    throw error("Título, duração e classificação são obrigatórios.");
  data.durationMinutes = Number(data.durationMinutes);
  return prisma.$transaction(async (tx) => {
    const movie = await tx.movie.create({
      data: {
        ...data,
        genres: { create: parsedGenreIds.map((genreId) => ({ genreId })) },
      },
      include: includes,
    });
    await audit(tx, actorId, "MOVIE_CREATED", "Movie", movie.id);
    return serializeMovie(movie);
  });
}
export async function update(id, payload, actorId) {
  const { genreIds, ...data } = payload ?? {};
  if (genreIds !== undefined && !Array.isArray(genreIds))
    throw error("genreIds deve ser uma lista.");
  const movieId = requireId(id);
  const parsedGenreIds = genreIds?.map((genreId) =>
    requireId(genreId, "Gênero"),
  );
  validate(data);
  if (data.durationMinutes !== undefined)
    data.durationMinutes = Number(data.durationMinutes);
  const movie = await prisma.$transaction(async (tx) => {
    if (genreIds !== undefined)
      await tx.movieGenre.deleteMany({ where: { movieId } });
    const updated = await tx.movie.update({
      where: { id: movieId },
      data: {
        ...data,
        ...(genreIds !== undefined
          ? {
              genres: {
                create: parsedGenreIds.map((genreId) => ({ genreId })),
              },
            }
          : {}),
      },
      include: includes,
    });
    await audit(tx, actorId, "MOVIE_UPDATED", "Movie", movieId);
    return updated;
  });
  return serializeMovie(movie);
}
export async function deactivate(id, actorId) {
  const movieId = requireId(id);
  return prisma.$transaction(async (tx) => {
    const movie = await tx.movie.update({
      where: { id: movieId },
      data: { active: false },
    });
    await audit(tx, actorId, "MOVIE_DEACTIVATED", "Movie", movieId);
    return movie;
  });
}
