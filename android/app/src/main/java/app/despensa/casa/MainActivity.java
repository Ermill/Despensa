package app.despensa.casa;

import android.os.Bundle;
import android.os.Environment;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import java.io.File;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // As fotografias dos talões são temporárias: apaga as que sobraram do uso anterior.
        if (savedInstanceState == null) {
            File pasta = getExternalFilesDir(Environment.DIRECTORY_PICTURES);
            File[] fotos = pasta == null ? null : pasta.listFiles();
            if (fotos != null) {
                for (File foto : fotos) foto.delete();
            }
        }
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
