import { ApiError } from "src/@modules/shared/apiError";
import { PessoaServico, PessoasRepository } from "src/@modules/servicos/pessoas/pessoas.repository";

/** Pessoa do token nas rotas /servicos/app; sem cadastro → 403. */
export async function pessoaDoReq(req: any, repository: PessoasRepository): Promise<PessoaServico> {
  const pessoa = await repository.porUsuario(req.companyUuid, req.userUuid);
  if (!pessoa) throw new ApiError("Cadastro não encontrado", 403);
  return pessoa;
}
