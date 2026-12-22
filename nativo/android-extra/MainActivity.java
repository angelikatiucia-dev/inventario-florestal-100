package br.com.florest.inventario;

import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle estado) {
        registerPlugin(ArquivoRecebidoPlugin.class);
        // reaberto pela lista de apps recentes ou recriado pelo sistema: o arquivo já foi tratado antes
        boolean repetido = estado != null || (getIntent().getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0;
        if (!repetido) ArquivoRecebidoPlugin.guardar(getIntent());
        super.onCreate(estado);
    }

    // com o app já aberto, o próprio Capacitor repassa o arquivo novo ao plugin (handleOnNewIntent)
}
