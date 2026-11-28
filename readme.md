\# Gestão Haras

## Domínio não autorizado no Firebase Authentication

Se o login apresentar `auth/unauthorized-domain`, o hostname usado para abrir a aplicação precisa estar na lista de domínios autorizados do projeto Firebase:

1. Abra **Firebase Console → Authentication → Settings → Authorized domains**.
2. Adicione o hostname da aplicação (sem `https://` nem caminhos), por exemplo `localhost` para desenvolvimento ou o domínio publicado.
3. Salve a alteração e tente entrar novamente.

Esse ajuste é feito no Console do Firebase, não no código da aplicação.

