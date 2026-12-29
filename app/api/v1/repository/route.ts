import { readDaily, writeDaily } from "@/lib/server/daily-api";
import { repositoryChange } from "@/shared/repository";
import { changeRepository, getRepository } from "@/features/dsa/repository/service";

export function GET(request: Request) {
  return readDaily(request, getRepository);
}
export function POST(request: Request) {
  return writeDaily(request, repositoryChange, changeRepository, true);
}
