# Despensa

App Android para a casa: lista de compras, orçamento mensal, contas para pagar, evolução dos gastos e promoções do Continente, Pingo Doce, Auchan, Lidl e Aldi. Do Intermarché abre o site, porque este não permite leitura automática.

## Instalar no telemóvel

1. No telemóvel, abre a página **Releases** deste projeto e carrega em `despensa.apk`.
2. O Android pergunta se confias no browser para instalar apps. Autoriza e carrega em **Instalar**.
3. As versões novas instalam-se por cima, sem perder dados. A app avisa quando há uma.


## Onde ficam os dados

| Dados | Onde ficam |
|---|---|
| Lista, compras, orçamento, contas, nomes | Nos telemóveis da casa |
| Gastos e contas pessoais | Só no telemóvel de quem os regista; nunca entram na partilha |
| Localização e lojas próximas | Só no telemóvel que fez a pesquisa |
| Fotografia do talão | Lida no telemóvel; a cópia temporária é apagada quando a app volta a arrancar |
| Promoções | Lidas dos sites pelo telemóvel; nunca publicadas aqui |

- **Partilha:** desligada até criares um código da casa. As alterações vão cifradas (AES‑256) pelo serviço público [ntfy.sh](https://ntfy.sh), que as guarda até 12 horas. O serviço vê o endereço IP e as horas, mas não o conteúdo. Se os telemóveis passarem mais tempo desencontrados, acertam-se quando ambos usarem a app no mesmo período de 12 horas.
- **Lojas próximas:** a lista das lojas do país (OpenStreetMap) vai dentro da app, por isso a localização não sai do telemóvel. É atualizada todos os meses neste projeto e chega aos telemóveis na versão seguinte da app.
- **Avisos das contas:** são marcados no próprio telemóvel, por volta das 9h. Uma conta criada no outro telemóvel só gera aviso neste depois de abrires a app.
- **Sem cópia automática na nuvem:** desinstalar a app apaga os dados desse telemóvel. Em *Casa → Exportar CSV* podes guardar uma cópia (por exemplo, no Drive) e repô-la com *Importar CSV*. A lista de compras não vai no ficheiro. Com a partilha ligada, o outro telemóvel tem uma cópia.

## Limites conhecidos

- As promoções são as que aparecem nas primeiras páginas das categorias de cada site, não o folheto inteiro. Os preços podem ser diferentes na loja.
- Se um supermercado mudar o site, a leitura dessa loja deixa de funcionar até se corrigir `src/js/promos.js`. A app avisa e o resto continua a funcionar.
- A leitura respeita o `robots.txt` de cada site (verificado em dezembro de 2026) e é feita no máximo duas vezes por dia, salvo pedido manual. Antes de distribuir a app a mais pessoas, confirma os termos de cada site.
- Em 2027, a Google vai exigir que as apps instaladas fora da Play Store estejam registadas. Para uso familiar há uma conta gratuita de «distribuição limitada», até 20 dispositivos.

## Desenvolvimento

Precisa de Node 24 e JDK 21.

```
npm ci
npm test
npm run build
npx cap sync android
```

Licença MIT. Não é uma app oficial de nenhum supermercado. Dados de lojas © colaboradores do OpenStreetMap.
