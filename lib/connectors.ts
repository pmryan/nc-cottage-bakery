import { CONNECTORS, getConnector, type ConnectorDefinition } from './connector-catalog';
import { getSecret, isUsableSecret } from './secrets';

export function isConnectorEnabled(id: string): boolean {
  const connector = getConnector(id);
  if (!connector) return false;
  return connector.requiredKeys.every((key) => isUsableSecret(getSecret(key)));
}

export function fieldStatus(connector: ConnectorDefinition) {
  return connector.fields.map((field) => {
    const current = getSecret(field.key);
    const configured = isUsableSecret(current);
    return {
      key: field.key,
      label: field.label,
      secret: field.secret,
      help: field.help,
      placeholder: field.placeholder,
      options: field.options,
      configured,
      value: field.secret || !configured ? null : current ?? null,
    };
  });
}

export function connectorSummaries(origin: string) {
  return CONNECTORS.map((connector) => ({
    id: connector.id,
    name: connector.name,
    group: connector.group,
    description: connector.description,
    docsUrl: connector.docsUrl,
    enabled: isConnectorEnabled(connector.id),
    authProviderId: connector.authProviderId ?? null,
    callbackUrl: connector.callbackPath ? `${origin}${connector.callbackPath}` : null,
    fields: fieldStatus(connector),
  }));
}

export function enabledAuthProviderIds(): string[] {
  return CONNECTORS.filter((connector) => connector.authProviderId && isConnectorEnabled(connector.id)).map(
    (connector) => connector.authProviderId as string
  );
}
