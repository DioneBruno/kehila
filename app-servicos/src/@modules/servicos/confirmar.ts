import { Dialog } from "quasar";

export function confirmar(titulo: string, mensagem: string, ok = "Sim", cancelar = "Voltar"): Promise<boolean> {
  return new Promise((resolve) => {
    Dialog.create({
      title: titulo,
      message: mensagem,
      persistent: true,
      ok: { label: ok, color: "primary", noCaps: true, unelevated: true },
      cancel: { label: cancelar, flat: true, noCaps: true },
    })
      .onOk(() => resolve(true))
      .onCancel(() => resolve(false))
      .onDismiss(() => resolve(false));
  });
}
