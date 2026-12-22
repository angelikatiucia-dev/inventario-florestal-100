package br.com.florest.inventario;

import android.content.Intent;
import android.net.Uri;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;

/** Entrega ao app o arquivo que a pessoa abriu com o Florest ou compartilhou com ele (WhatsApp, e-mail, Arquivos). */
@CapacitorPlugin(name = "ArquivoRecebido")
public class ArquivoRecebidoPlugin extends Plugin {

    private static Uri pendente;

    @SuppressWarnings("deprecation")
    static synchronized boolean guardar(Intent intent) {
        if (intent == null) return false;
        Uri uri = null;
        if (Intent.ACTION_VIEW.equals(intent.getAction())) uri = intent.getData();
        else if (Intent.ACTION_SEND.equals(intent.getAction())) uri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
        // só conteúdo entregue por outro app; nunca um caminho direto de arquivo
        if (uri == null || !"content".equals(uri.getScheme())) return false;
        pendente = uri;
        return true;
    }

    private static synchronized Uri retirar() {
        Uri uri = pendente;
        pendente = null;
        return uri;
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        if (guardar(intent)) notifyListeners("arquivo", new JSObject());
    }

    /** Copia o arquivo para o cache do app e devolve o endereço da cópia; vazio se não há arquivo esperando. */
    @PluginMethod
    public void pegar(PluginCall call) {
        Uri uri = retirar();
        JSObject resposta = new JSObject();
        if (uri == null) {
            call.resolve(resposta);
            return;
        }
        File copia = new File(getContext().getCacheDir(), "recebido-" + System.currentTimeMillis() + ".txt");
        try (InputStream entrada = getContext().getContentResolver().openInputStream(uri); OutputStream saida = new FileOutputStream(copia)) {
            byte[] bloco = new byte[65536];
            int n;
            while ((n = entrada.read(bloco)) > 0) saida.write(bloco, 0, n);
        } catch (Exception e) {
            copia.delete();
            call.reject("Não foi possível ler o arquivo recebido. Baixe de novo e tente outra vez.");
            return;
        }
        resposta.put("uri", Uri.fromFile(copia).toString());
        call.resolve(resposta);
    }
}
