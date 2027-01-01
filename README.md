# Controle de pneus

App web, em português, para controlar os pneus de cavalos e carretas. Funciona no celular e no computador.

## Testar agora

```bash
npm install
npm run dev
```

Abra o endereço que aparecer. Sem configuração, o app abre em **modo demonstração**: uma frota fictícia, salva só naquele navegador. Em *Ajustes* dá para apagar tudo e começar com veículos próprios.

`npm test` roda os testes das regras do banco.

## Stack

| Parte | Escolha | Motivo |
|---|---|---|
| Tela | React, TypeScript e Vite | Site estático: hospeda em qualquer lugar e pode ir para a tela inicial do celular |
| Nuvem | Supabase (Postgres, login e regras de acesso) | O histórico pede banco relacional. O login e as permissões já servem para borracheiros e motoristas |
| Demonstração e testes | PGlite (Postgres dentro do navegador) | Usa exatamente o mesmo SQL da nuvem |

As regras (posição ocupada, km coerente, um pneu por lugar) ficam em funções do banco. Cada movimentação grava tudo ou nada.

## Modelo de dados

- **implementos**: cavalos e carretas. Guarda a disposição (`eixos`: simples ou duplo, da frente para trás) e os `estepes`.
- **posicoes**: cada lugar de pneu, gerado a partir da disposição. Ex.: `2EE` é eixo 2, esquerdo, externo.
- **motoristas**: ligados ao cavalo; no futuro, a um usuário.
- **engates**: cavalo, carreta, início e fim, com a data e o km do cavalo em cada ponta. Trocar de cavalo encerra um engate e abre outro, sem perder o anterior.
- **pneus**: marca, modelo, vida, sulco, DOT, fogo, banda e série, mais onde o pneu está agora.
- **movimentacoes** e **movimentacao_itens**: data, km (só no cavalo), quem vistoriou, origem, destino e sulco de cada pneu.
- **configuracoes**: limites do alerta de sulco.
- **perfis**: papel de cada usuário (`admin`, `borracheiro`, `motorista`) e se está liberado.

O SQL está em `supabase/migrations`. Na V1 só o administrador lê e grava.

## Colocar na nuvem

1. Crie um projeto em [supabase.com](https://supabase.com).
2. Em **SQL Editor**, rode os seis arquivos de `supabase/migrations`, um por vez, na ordem do nome.
3. Em **Authentication**, desative o cadastro de novos usuários. Depois crie o seu usuário, com e-mail e senha. **O primeiro usuário criado vira administrador.**
4. No **SQL Editor**, ajuste o seu nome: `update perfis set nome = 'João';`
5. Copie a URL do projeto e a chave **publicável** (`publishable` ou `anon`). Nunca use a chave `secret` ou `service_role` aqui.
6. Hospede em Vercel, Netlify ou Cloudflare Pages ligando este repositório. Comando: `npm run build`; pasta: `dist`; variáveis: `VITE_SUPABASE_URL` e `VITE_SUPABASE_KEY`.
7. Abra o endereço no celular e escolha *Adicionar à tela de início*.

Para rodar no computador com os dados da nuvem, copie `.env.example` para `.env.local` e preencha.

## Regras que vale conhecer

- **Mapa e entrada são coisas diferentes.** O mapa registra o pneu que já estava no veículo. Se o lugar já teve pneu, colocar outro é uma *entrada*.
- **Desfazer** vale para a movimentação mais recente dos pneus envolvidos.
- **O sulco** só se corrige na ficha antes da primeira movimentação. Depois, vem das medições.
- **O km é só do cavalo.** A carreta não tem km no cadastro nem nas movimentações.
- **Passar um pneu de um veículo para outro** é uma saída para o estoque e uma entrada no outro, em dois lançamentos.
