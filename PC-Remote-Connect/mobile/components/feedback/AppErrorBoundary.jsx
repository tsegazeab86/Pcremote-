import React from 'react';
import { Text, View } from 'react-native';
import { AlertTriangle, RotateCcw } from 'lucide-react-native';
import { darkTheme } from '../../theme/themes';
import { en } from '../../translations/en';
import { am } from '../../translations/am';
import { PrimaryButton } from '../buttons';
import { diagnosticService } from '../../services/diagnostics/DiagnosticService';
import { defaultConnectionManager } from '../../services/connection/ConnectionManager';
import { usePreferencesStore } from '../../store/usePreferencesStore';

/**
 * Top-level UI ErrorBoundary to recover cleanly from unexpected render errors.
 * Automatically closes active remote sockets cleanly (without bypassing auth) and preserves saved pairings.
 */
export class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      errorName: '',
    };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorName: error?.name || 'RenderError',
    };
  }

  componentDidCatch(error) {
    try {
      diagnosticService.recordEvent({
        category: 'ui_crash',
        code: error?.name || 'RenderError',
        summary: 'Recovered from UI render exception safely without altering auth trust store.',
      });
    } catch {
      // Ignore secondary logging failures
    }
  }

  handleRecover = async () => {
    try {
      await defaultConnectionManager.disconnect();
    } catch {
      // Non-fatal
    }
    this.setState({ hasError: false, errorName: '' });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const lang = usePreferencesStore.getState()?.language === 'am' ? am : en;
    const copy = lang.settings?.recovery || en.settings;

    return (
      <View
        style={{
          flex: 1,
          backgroundColor: darkTheme.colors.background,
          justifyContent: 'center',
          alignItems: 'center',
          padding: 24,
        }}
      >
        <View
          style={{
            width: '100%',
            maxWidth: 420,
            backgroundColor: darkTheme.colors.surface,
            borderRadius: 20,
            borderWidth: 1,
            borderColor: darkTheme.colors.border,
            padding: 24,
            gap: 16,
            alignItems: 'center',
          }}
        >
          <View
            style={{
              width: 56,
              height: 56,
              borderRadius: 28,
              backgroundColor: 'rgba(245, 158, 11, 0.14)',
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            <AlertTriangle size={28} color={darkTheme.colors.warning} />
          </View>
          <Text
            style={[
              darkTheme.typography.h3,
              { color: darkTheme.colors.mainText, textAlign: 'center' },
            ]}
          >
            {copy.recoveryTitle || 'Recovered From Screen Error'}
          </Text>
          <Text
            style={[
              darkTheme.typography.bodySmall,
              { color: darkTheme.colors.secondaryText, textAlign: 'center', lineHeight: 20 },
            ]}
          >
            {copy.recoveryBody ||
              'An unexpected UI error occurred. Your saved PCs remain preserved and active remote controls were safely closed.'}
          </Text>
          <Text style={[darkTheme.typography.caption, { color: darkTheme.colors.mutedText }]}>
            {this.state.errorName}
          </Text>
          <PrimaryButton
            label={copy.recoveryBtn || 'Reload Screen Safely'}
            icon={<RotateCcw size={16} color="#061224" />}
            onPress={this.handleRecover}
            style={{ width: '100%' }}
          />
        </View>
      </View>
    );
  }
}
