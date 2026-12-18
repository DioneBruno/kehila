import { CallHandler, ExecutionContext, Injectable, NestInterceptor, PayloadTooLargeException } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { catchError, Observable, throwError } from "rxjs";
import { limiteFotoBytes, mensagemTamanho } from "src/@modules/servicos/arquivos/arquivos.service";
import { ApiError } from "src/@modules/shared/apiError";

/** Troca o 413 do multer pela mensagem de tamanho do módulo (mesmo texto da URL assinada). */
@Injectable()
export class ImagemGrandeInterceptor implements NestInterceptor {
  intercept(_ctx: ExecutionContext, next: CallHandler<unknown>): Observable<unknown> {
    return next
      .handle()
      .pipe(
        catchError((erro: unknown) =>
          throwError(() => (erro instanceof PayloadTooLargeException ? new ApiError(mensagemTamanho("foto"), 400) : erro)),
        ),
      );
  }
}

/** Imagem enviada pelo painel no campo `arquivo` (multipart), como no Imóveis; até o limite de foto. */
export const UPLOAD_IMAGEM = FileInterceptor("arquivo", { limits: { fileSize: limiteFotoBytes() + 1, files: 1 } });
